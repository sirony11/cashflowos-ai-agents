import { sendTeamDigest } from '@/lib/team-digest'

// The daily cron (vercel.json: 01:00 UTC = 9am Malaysia).
// Sends the team task alerts: overdue / due-soon to officers, leads and admins.
//
// AUTH FAILS CLOSED: with no CRON_SECRET set it returns 401 to everyone. Vercel Cron
// sends the Bearer token automatically once the same value is in your Vercel env.

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim()
  const authed = !!secret && req.headers.get('authorization') === `Bearer ${secret}`
  if (!authed) return new Response('forbidden', { status: 401 })

  const team = await sendTeamDigest()
  return Response.json({ ok: true, team_alerts_sent: team.sent, team_overdue: team.overdue })
}
