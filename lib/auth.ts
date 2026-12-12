import 'server-only'
import crypto from 'crypto'
import { cookies } from 'next/headers'
import { supabase, supabaseConfigured } from '@/lib/supabase'

// Personal logins: email + password, three roles, invite/reset links.
// Passwords are hashed with scrypt; cookies hold a random token whose sha256 is
// stored in app_sessions (so a DB leak can't be replayed as a cookie).

export type Role = 'admin' | 'staff' | 'viewer'
export type AppUser = {
  id: number
  email: string
  name: string
  role: Role
  status: 'invited' | 'active' | 'disabled'
  telegram_id: string | null
  photo: string | null
  created_at: string
  last_login_at: string | null
}

export const COOKIE = 'cfo_session'
const SESSION_DAYS = 30
export const LINK_DAYS = 7
const USER_COLS = 'id,email,name,role,status,telegram_id,photo,created_at,last_login_at'

export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex')
export const newToken = () => crypto.randomBytes(32).toString('base64url')

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16)
  const key = crypto.scryptSync(pw, salt, 64)
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`
}

export function verifyPassword(pw: string, stored: string | null): boolean {
  if (!stored) return false
  const [algo, saltHex, keyHex] = stored.split('$')
  if (algo !== 'scrypt' || !saltHex || !keyHex) return false
  const key = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), 64)
  const want = Buffer.from(keyHex, 'hex')
  return want.length === key.length && crypto.timingSafeEqual(key, want)
}

export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters.'
  return null
}

// ---- sessions --------------------------------------------------------------

export async function createSession(userId: number): Promise<string> {
  const token = newToken()
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5)
  const { error } = await supabase.from('app_sessions').insert({
    token_hash: sha256(token), user_id: userId, expires_at: expires.toISOString(),
  })
  if (error) throw new Error(error.message)
  return token
}

export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_DAYS * 86400,
}

// The signed-in user for this request, or null. Disabled users get null.
export async function getCurrentUser(): Promise<AppUser | null> {
  if (!supabaseConfigured) return null
  const token = (await cookies()).get(COOKIE)?.value
  if (!token) return null
  const { data } = await supabase
    .from('app_sessions')
    .select(`expires_at, app_users(${USER_COLS})`)
    .eq('token_hash', sha256(token))
    .maybeSingle()
  if (!data || new Date(data.expires_at as string) < new Date()) return null
  const u = (data as any).app_users as AppUser | null
  if (!u || u.status !== 'active') return null
  return u
}

export async function deleteSession(token: string) {
  await supabase.from('app_sessions').delete().eq('token_hash', sha256(token))
}

export async function deleteUserSessions(userId: number) {
  await supabase.from('app_sessions').delete().eq('user_id', userId)
}

// ---- users -----------------------------------------------------------------

export async function hasAdmin(): Promise<boolean> {
  const { count, error } = await supabase
    .from('app_users').select('id', { count: 'exact', head: true })
    .eq('role', 'admin').eq('status', 'active')
  if (error) throw new Error(error.message)
  return (count ?? 0) > 0
}

export async function listUsers(): Promise<AppUser[]> {
  const { data, error } = await supabase.from('app_users').select(USER_COLS).order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as AppUser[]
}

export async function findUserByEmail(email: string) {
  const { data } = await supabase
    .from('app_users').select(`${USER_COLS},password_hash`)
    .eq('email', email.trim().toLowerCase()).maybeSingle()
  return data as (AppUser & { password_hash: string | null }) | null
}

export async function findUserByToken(token: string) {
  const { data } = await supabase
    .from('app_users').select(`${USER_COLS},token_expires_at`)
    .eq('token_hash', sha256(token)).maybeSingle()
  if (!data || !data.token_expires_at || new Date(data.token_expires_at) < new Date()) return null
  if (data.status === 'disabled') return null
  return data as AppUser
}

// New invite/reset link token for a user. Returns the raw token (shown once).
export async function issueLink(userId: number): Promise<string> {
  const token = newToken()
  const expires = new Date(Date.now() + LINK_DAYS * 864e5)
  const { error } = await supabase.from('app_users')
    .update({ token_hash: sha256(token), token_expires_at: expires.toISOString() })
    .eq('id', userId)
  if (error) throw new Error(error.message)
  return token
}

// ---- Telegram --------------------------------------------------------------

// Role for a Telegram sender: a linked, active app user → their role. The ids in
// TELEGRAM_ALLOWED_USER_IDS / OWNER_CHAT_ID (the original setup) count as admin.
export async function telegramRole(tgId: unknown): Promise<{ role: Role; user: AppUser | null } | null> {
  const id = String(tgId ?? '').trim()
  if (!id) return null
  if (supabaseConfigured) {
    const { data } = await supabase.from('app_users').select(USER_COLS).eq('telegram_id', id).maybeSingle()
    if (data) return data.status === 'active' ? { role: data.role as Role, user: data as AppUser } : null
  }
  const envIds = [process.env.OWNER_CHAT_ID, ...(process.env.TELEGRAM_ALLOWED_USER_IDS || '').split(',')]
    .map(s => (s || '').trim()).filter(Boolean)
  return envIds.includes(id) ? { role: 'admin', user: null } : null
}

// ---- activity log ----------------------------------------------------------

export async function logActivity(user: { id: number; name: string } | null, action: string, detail?: string) {
  if (!supabaseConfigured) return
  const { error } = await supabase.from('user_activity').insert({
    user_id: user?.id ?? null, user_name: user?.name ?? 'Telegram owner', action, detail: detail ?? null,
  })
  if (error) console.error('[CFO] logActivity failed:', error.message)
}
