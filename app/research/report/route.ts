import { getCurrentUser, logActivity } from '@/lib/auth'
import { getMe } from '@/lib/team'
import { buildReport, reportHtml, type CompKey } from '@/lib/overhang-report'

export const dynamic = 'force-dynamic'

// GET /research/report?state=Johor&comp=residential  →  a Word-ready overhang quick report
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return new Response('Please sign in.', { status: 401 })
  const url = new URL(req.url)
  const r = buildReport(url.searchParams.get('state') ?? '', (url.searchParams.get('comp') ?? 'residential') as CompKey)
  if (!r) return new Response('Unknown state or component.', { status: 400 })
  const me = await getMe(user)
  await logActivity(me, 'Downloaded overhang report', `${r.state} · ${r.comp.label}`).catch(() => {})
  const name = `Overhang-${r.state}-${r.comp.key}-${r.period}`.replace(/[^A-Za-z0-9-]+/g, '_')
  return new Response('\ufeff' + reportHtml(r), {
    headers: { 'Content-Type': 'application/msword; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.doc"`, 'Cache-Control': 'no-store' },
  })
}
