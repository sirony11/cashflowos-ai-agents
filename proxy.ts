import { NextResponse, type NextRequest } from 'next/server'

// 🔒 Don't edit — this keeps your robot safe.
// The first lock on the door: no session cookie → /login. The cookie is then
// checked properly against the database in app/layout.tsx (getCurrentUser), which
// also bounces expired, signed-out or disabled users back to /login.
// If Supabase isn't configured yet we don't gate anything — the app shows a calm
// setup banner instead, so a half-configured clone never locks you out.
export function proxy(req: NextRequest) {
  const configured = Boolean((process.env.SUPABASE_URL ?? '').trim() && (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim())
  const headers = new Headers(req.headers)
  headers.set('x-gated-path', req.nextUrl.pathname)   // tells the layout this page needs a user
  if (!configured || req.cookies.get('cfo_session')?.value) {
    return NextResponse.next({ request: { headers } })
  }
  const url = req.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  return NextResponse.redirect(url)
}

// Every page is gated EXCEPT these, which must stay reachable signed-out:
//   • /login, /api/login, /invite/*, /api/invite — signing in / accepting an invite
//   • /api/telegram   — Telegram's webhook (has its own secret-header guard)
//   • /api/cron-daily — the daily cron (has its own fail-closed Bearer guard)
//   • /api/cron-napic — the monthly NAPIC-report check (same Bearer guard)
//   • manifest, icons, _next, favicon — static assets the install/render needs
export const config = {
  matcher: [
    '/((?!login|api/login|invite|api/invite|api/telegram|api/cron-daily|api/cron-napic|manifest\\.webmanifest|manifest\\.json|icons|_next|favicon\\.ico|logo\\.png|icon\\.png|apple-icon\\.png).*)',
  ],
}
