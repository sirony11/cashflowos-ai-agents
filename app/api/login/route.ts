import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import {
  COOKIE, cookieOptions, createSession, findUserByEmail, hasAdmin, hashPassword,
  logActivity, passwordProblem, verifyPassword,
} from '@/lib/auth'

// Personal email + password login.
//  • GET  → { needsSetup } — true until the first Admin account exists.
//  • POST { email, password }                        → sign in
//  • POST { setup: true, passcode, name, email, password } → create the FIRST Admin.
//    Only works while no Admin exists, and needs the old APP_PASSCODE, so a
//    stranger can't claim a fresh install. After that the passcode stops working.

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const fail = (reason: string, status = 400) => NextResponse.json({ ok: false, reason }, { status })

function samePasscode(submitted: string, real: string) {
  const a = crypto.createHash('sha256').update(submitted.trim()).digest()
  const b = crypto.createHash('sha256').update(real.trim()).digest()
  return crypto.timingSafeEqual(a, b)
}

export async function GET() {
  if (!supabaseConfigured) return NextResponse.json({ needsSetup: false, configured: false })
  try {
    return NextResponse.json({ needsSetup: !(await hasAdmin()), configured: true })
  } catch {
    return NextResponse.json({ needsSetup: false, configured: true, dbError: true })
  }
}

export async function POST(req: Request) {
  if (!supabaseConfigured) return fail('not_configured')
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return fail('bad_request')
  const email = String(body.email ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')
  if (!email || !password) return fail('missing')

  let user
  if (body.setup) {
    if (await hasAdmin()) return fail('already_setup', 409)
    const passcode = (process.env.APP_PASSCODE ?? '').trim()
    if (!passcode || !samePasscode(String(body.passcode ?? ''), passcode)) return fail('wrong_passcode', 401)
    const name = String(body.name ?? '').trim()
    if (!name) return fail('missing')
    const problem = passwordProblem(password)
    if (problem) return NextResponse.json({ ok: false, reason: 'weak', message: problem }, { status: 400 })
    const { data, error } = await supabase.from('app_users').upsert({
      email, name, role: 'admin', status: 'active', password_hash: hashPassword(password),
      token_hash: null, token_expires_at: null,
    }, { onConflict: 'email' }).select('id,name').single()
    if (error) return fail(error.message, 500)
    user = data
    await logActivity(user, 'Created the first Admin account')
  } else {
    const found = await findUserByEmail(email)
    if (!found || found.status !== 'active' || !verifyPassword(password, found.password_hash)) {
      return fail(found?.status === 'disabled' ? 'disabled' : 'wrong_login', 401)
    }
    user = found
  }

  const token = await createSession(user.id)
  await supabase.from('app_users').update({ last_login_at: new Date().toISOString() }).eq('id', user.id)
  await logActivity(user, 'Logged in')
  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE, token, cookieOptions)
  return res
}
