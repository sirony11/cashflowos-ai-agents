import { supabase, supabaseConfigured } from '@/lib/supabase'
import { sendMessage } from '@/lib/telegram'
import { checkNapic } from '@/lib/napic-watch'

// Monthly cron (vercel.json: 1st of the month, 01:00 UTC = 9am Malaysia).
// Checks NAPIC for a newer national property market report than the one in the Research tab and, if there is one,
// tells the admins on Telegram. It never changes any figures — the numbers are updated only after they are checked.
// AUTH FAILS CLOSED like the daily cron: no CRON_SECRET → 401.
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return new Response('forbidden', { status: 401 })
  const url = new URL(req.url)
  const dry = url.searchParams.get('dry') === '1'
  const known = dry ? url.searchParams.get('known') ?? undefined : undefined     // dry-run only: pretend an older report is loaded
  let r
  try { r = await checkNapic(known) } catch (e: any) {
    // couldn't read NAPIC (site down / layout changed): say so, but only to the admins and not every month in silence
    if (!dry && supabaseConfigured) await tell(`⚠️ <b>Research check</b>: could not read the NAPIC report page (${String(e?.message ?? e).slice(0, 120)}). Check napic.jpph.gov.my by hand.`)
    return Response.json({ ok: false, error: String(e?.message ?? e) }, { status: 502 })
  }
  let told = 0
  if (r.isNew && !dry) told = await tell([`📊 <b>NAPIC has a new report: ${r.latest!.name}</b>`, `The Research tab still shows ${r.known}.`,
    `To update it, tell Claude: <i>"update the Research tab with the new NAPIC report"</i> — it will download it (you say yes), check every number adds up, then publish.`, r.latest!.pdf ? r.latest!.pdf : ''].filter(Boolean).join('\n'))
  return Response.json({ ok: true, dry_run: dry, known: r.known, latest: r.latest, new_report: r.isNew, admins_told: told })
}

async function tell(text: string) {
  const { data } = await supabase.from('app_users').select('telegram_id').eq('role', 'admin').eq('status', 'active').not('telegram_id', 'is', null)
  let n = 0
  for (const a of (data ?? []) as { telegram_id: number }[]) { await sendMessage(a.telegram_id, text).catch(() => {}); n++ }
  return n
}
