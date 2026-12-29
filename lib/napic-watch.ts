import 'server-only'
import { SOURCE } from '@/lib/napic-overhang'

// Looks at NAPIC's "Property Market Report First Half / Region" archive and finds the newest
// national report ("Property Market Report H1 2026"). Read-only: it never downloads the PDF.
const PAGE = SOURCE.url
const UA = 'Mozilla/5.0 (compatible; SoarHighOS-research-check)'
export type Found = { name: string; year: number; half: 1 | 2; pdf: string | null }

const attr = (s: string) => s.replace(/&amp;/g, '&')
async function listYear(year: number, cookie: string, token: string, key: string): Promise<Found[]> {
  const body = new URLSearchParams({ _token: token, _session_key: key, 'Filter[year]': String(year) })
  const res = await fetch(PAGE, {
    method: 'POST', body, cache: 'no-store', signal: AbortSignal.timeout(20000),
    headers: { 'User-Agent': UA, Cookie: cookie, 'X-Requested-With': 'XMLHttpRequest', 'X-OCTOBER-REQUEST-HANDLER': 'onFilterArchives', 'X-OCTOBER-REQUEST-PARTIALS': 'archives/table&archives/paginate' },
  })
  if (!res.ok) throw new Error(`NAPIC list ${year}: HTTP ${res.status}`)
  const html: string = (await res.json())['archives/table'] ?? ''
  const out: Found[] = []
  for (const m of html.matchAll(/<a[^>]*href="([^"]+)"[^>]*>\s*(Property Market Report H([12]) (\d{4}))\s*</g))
    out.push({ name: m[2], year: Number(m[4]), half: Number(m[3]) as 1 | 2, pdf: attr(m[1]) })
  // fall back to the plain title text if the link markup changes
  if (!out.length) for (const m of html.matchAll(/Property Market Report H([12]) (\d{4})/g)) if (!/(East|Northern|Southern|Central|Region)/.test(html.slice(Math.max(0, m.index! - 20), m.index!)))
    out.push({ name: m[0], year: Number(m[2]), half: Number(m[1]) as 1 | 2, pdf: null })
  return out
}

export async function checkNapic(known: string = SOURCE.period): Promise<{ known: string; latest: Found | null; isNew: boolean }> {
  const page = await fetch(PAGE, { headers: { 'User-Agent': UA }, cache: 'no-store', signal: AbortSignal.timeout(20000) })
  if (!page.ok) throw new Error(`NAPIC page: HTTP ${page.status}`)
  const html = await page.text()
  const token = html.match(/name="_token" type="hidden" value="([^"]+)"/)?.[1], key = html.match(/name="_session_key" type="hidden" value="([^"]+)"/)?.[1]
  if (!token || !key) throw new Error('NAPIC page layout changed (no form token)')
  const cookie = (page.headers.getSetCookie?.() ?? []).map(c => c.split(';')[0]).join('; ')
  const now = new Date().getFullYear()
  const found: Found[] = []
  for (const y of [now, now - 1]) found.push(...(await listYear(y, cookie, token, key)))
  const latest = found.sort((a, b) => b.year * 10 + b.half - (a.year * 10 + a.half))[0] ?? null
  const k = known.match(/H([12]) (\d{4})/)
  const knownRank = k ? Number(k[2]) * 10 + Number(k[1]) : 0
  return { known, latest, isNew: !!latest && latest.year * 10 + latest.half > knownRank }
}
