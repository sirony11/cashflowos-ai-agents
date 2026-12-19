import { sendTeamDigest } from '@/lib/team-digest'
import { sweepShotTabs } from '@/lib/shots'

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

  // ?dry=1 → build the messages but send nothing (for checking). ?monday=1 forces the weekly drawdown run.
  const url = new URL(req.url)
  if (url.searchParams.get('dry') === '1') {
    const forceMonday = url.searchParams.get('monday') === '1' ? '2026-12-14' : undefined
    const team = await sendTeamDigest({ dryRun: true, today: forceMonday })
    return Response.json({ ok: true, dry_run: true, team_overdue: team.overdue, messages: team.preview })
  }
  await sweepShotTabs().catch(() => {})
  const team = await sendTeamDigest()
  return Response.json({ ok: true, team_alerts_sent: team.sent, team_overdue: team.overdue })
}
