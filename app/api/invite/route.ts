import { NextResponse } from 'next/server'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import {
  COOKIE, cookieOptions, createSession, deleteUserSessions, findUserByToken, hashPassword,
  logActivity, passwordProblem, sha256,
} from '@/lib/auth'

// Accept an invite or password-reset link: { token, password } → set the password,
// activate the account, sign them in. The link works once.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  if (!supabaseConfigured) return NextResponse.json({ ok: false, message: 'App not set up.' }, { status: 400 })
  const body = await req.json().catch(() => null)
  const token = String(body?.token ?? '')
  const password = String(body?.password ?? '')
  const user = token ? await findUserByToken(token) : null
  if (!user) return NextResponse.json({ ok: false, message: 'This link has expired or was already used. Ask your admin for a new one.' }, { status: 400 })
  const problem = passwordProblem(password)
  if (problem) return NextResponse.json({ ok: false, message: problem }, { status: 400 })

  const wasInvited = user.status === 'invited'
  const { error } = await supabase.from('app_users').update({
    password_hash: hashPassword(password), status: 'active', token_hash: null, token_expires_at: null,
    last_login_at: new Date().toISOString(),
  }).eq('id', user.id).eq('token_hash', sha256(token))
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 500 })

  await deleteUserSessions(user.id)   // a reset signs out every old device
  await logActivity(user, wasInvited ? 'Accepted invite and set password' : 'Reset password')
  const session = await createSession(user.id)
  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE, session, cookieOptions)
  return res
}
