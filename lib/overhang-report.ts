import { DATA, SOURCE, type Row, type SectorKey } from '@/lib/napic-overhang'

export const STATES = ['WP Kuala Lumpur', 'WP Putrajaya', 'WP Labuan', 'Selangor', 'Johor', 'Pulau Pinang', 'Perak', 'Negeri Sembilan', 'Melaka', 'Kedah', 'Pahang', 'Terengganu', 'Kelantan', 'Perlis', 'Sabah', 'Sarawak'] as const
export const SECTORS: { key: SectorKey; label: string }[] = [
  { key: 'residential', label: 'Residential' }, { key: 'serviced', label: 'Serviced apartment' }, { key: 'shop', label: 'Shop' },
  { key: 'soho', label: 'SOHO' }, { key: 'industrial', label: 'Industrial' },
]
export type CompKey = SectorKey | 'landed' | 'highrise'
export const COMPONENTS: { key: CompKey; label: string; sector: SectorKey; note?: string }[] = [
  { key: 'residential', label: 'Residential (all)', sector: 'residential' },
  { key: 'landed', label: 'Residential · landed', sector: 'residential', note: 'terrace, semi-detached, cluster' },
  { key: 'highrise', label: 'Residential · high-rise', sector: 'residential', note: 'condominium & apartment' },
  { key: 'serviced', label: 'Serviced apartment', sector: 'serviced' },
  { key: 'shop', label: 'Shop', sector: 'shop' },
  { key: 'soho', label: 'SOHO', sector: 'soho' },
  { key: 'industrial', label: 'Industrial', sector: 'industrial' },
]

// NATIONAL mix of unsold completed residential (NAPIC H1 2026 report, Market Status). NAPIC does not publish this split by state in the report.
export const RES_MIX = {
  total: 33094,
  condoApt: { units: 14160, pct: 42.8 }, terrace: { units: 11547, pct: 34.9 }, semiD: { units: 3124, pct: 9.4 }, cluster: { units: 1411, pct: 4.3 },
  other: { units: 33094 - 14160 - 11547 - 3124 - 1411, pct: 8.6 },
  landed: { units: 11547 + 3124 + 1411, pct: 48.6 },
  price: [{ label: 'Below RM300,000', units: 12340, pct: 37.3 }, { label: 'RM300,001 – RM500,000', units: 9145, pct: 27.6 }, { label: 'RM500,001 – RM1 million', units: 8459, pct: 25.6 }, { label: 'Above RM1 million', units: 3150, pct: 9.5 }],
}

const NATIONAL = 'Malaysia'
const fmt = (n: number) => n.toLocaleString('en-MY')
const rmm = (n: number | null) => (n === null ? 'n/a' : n >= 1000 ? `RM ${(n / 1000).toFixed(2)} bil` : `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} mil`)
const pct = (a: number, b: number) => (b === 0 ? null : ((a - b) / b) * 100)
export const chg = (a: number, b: number) => { const p = pct(a, b); return p === null ? (a === 0 ? '–' : 'new') : `${p > 0 ? '+' : ''}${p.toFixed(1)}%` }
const share = (a: number, b: number) => (b === 0 ? '–' : `${((a / b) * 100).toFixed(1)}%`)

export type SectorLine = { key: SectorKey; label: string; c25: number; c26: number; change: string; v25: number | null; v26: number | null; natShare: string; rank: number | null; u26: number; n26: number }
export type TopLine = { rank: number; state: string; c26: number; c25: number; change: string; v26: number | null; natShare: string; mine: boolean }
export type Report = {
  state: string; comp: (typeof COMPONENTS)[number]; period: string
  lines: SectorLine[]; allUnits: number; allValue: number
  top3: TopLine[]; myRank: number | null; myLine: TopLine | null
  natUnits: number; natValue: number | null
  main: { byUnits: SectorLine | null; byValue: SectorLine | null; natByUnits: string; natByValue: string }
  takeaways: string[]
}

export function buildReport(state: string, compKey: CompKey): Report | null {
  const comp = COMPONENTS.find(c => c.key === compKey)
  if (!comp || !(STATES as readonly string[]).includes(state)) return null
  const lines: SectorLine[] = SECTORS.map(s => {
    const d = DATA[s.key]; const r: Row = d[state]; const nat = d[NATIONAL]
    const order = STATES.filter(x => d[x].c26 > 0).sort((a, b) => d[b].c26 - d[a].c26)
    const idx = order.indexOf(state as (typeof STATES)[number])
    return { key: s.key, label: s.label, c25: r.c25, c26: r.c26, change: chg(r.c26, r.c25), v25: r.v25, v26: r.v26, natShare: share(r.c26, nat.c26), rank: idx >= 0 ? idx + 1 : null, u26: r.u26, n26: r.n26 }
  })
  const allUnits = lines.reduce((a, l) => a + l.c26, 0), allValue = lines.reduce((a, l) => a + (l.v26 ?? 0), 0)
  const d = DATA[comp.sector], nat = d[NATIONAL]
  const ranked = [...STATES].sort((a, b) => d[b].c26 - d[a].c26)
  const toTop = (s: string, i: number): TopLine => ({ rank: i + 1, state: s, c26: d[s].c26, c25: d[s].c25, change: chg(d[s].c26, d[s].c25), v26: d[s].v26, natShare: share(d[s].c26, nat.c26), mine: s === state })
  const top3 = ranked.slice(0, 3).map(toTop)
  const myIdx = ranked.indexOf(state as (typeof STATES)[number])
  const myLine = d[state].c26 > 0 ? toTop(state, myIdx) : null
  const natSectors = SECTORS.map(s => ({ label: s.label, c: DATA[s.key][NATIONAL].c26, v: DATA[s.key][NATIONAL].v26 ?? 0 }))
  const nu = [...natSectors].sort((a, b) => b.c - a.c), nv = [...natSectors].sort((a, b) => b.v - a.v)
  const active = lines.filter(l => l.c26 > 0)
  const byUnits = [...active].sort((a, b) => b.c26 - a.c26)[0] ?? null
  const byValue = [...active].sort((a, b) => (b.v26 ?? 0) - (a.v26 ?? 0))[0] ?? null
  const main = { byUnits, byValue,
    natByUnits: `${nu[0].label} (${fmt(nu[0].c)} units), then ${nu[1].label} (${fmt(nu[1].c)})`,
    natByValue: `${nv[0].label} (${rmm(nv[0].v)}), then ${nv[1].label} (${rmm(nv[1].v)})` }

  const t: string[] = []
  const me = lines.find(l => l.key === comp.sector)!
  const cl = comp.sector === 'residential' ? 'residential' : comp.label.toLowerCase()
  if (me.c26 === 0) t.push(`${state} reports no unsold completed ${comp.sector === 'residential' ? 'residential' : comp.label.toLowerCase()} units in H1 2026 (H1 2025: ${fmt(me.c25)}).`)
  else t.push(`${state} has ${fmt(me.c26)} unsold completed ${cl} units worth ${rmm(me.v26)} — ${me.natShare} of the national ${fmt(nat.c26)} units, ranked #${me.rank} of 16. That is ${me.change === '–' ? 'unchanged' : me.change.startsWith('-') ? 'down ' + me.change.slice(1) : me.change === 'new' ? 'new since H1 2025' : 'up ' + me.change.slice(1)} on H1 2025 (${fmt(me.c25)} units).`)
  if (comp.key === 'landed' || comp.key === 'highrise') t.push(`Note: NAPIC does not publish landed vs high-rise by state, so the ${state} figures are all residential together (national split below).`)
  t.push(`Top 3 states nationally for ${comp.sector === 'residential' ? 'residential' : comp.label.toLowerCase()} overhang: ${top3.map(x => `${x.state} (${fmt(x.c26)} units, ${x.natShare})`).join('; ')}.`)
  if (byUnits) t.push(`In ${state}, overhang is mainly ${byUnits.label.toLowerCase()} by units (${fmt(byUnits.c26)} of ${fmt(allUnits)} units across all property types)${byValue && byValue.key !== byUnits.key ? `, and ${byValue.label.toLowerCase()} by value (${rmm(byValue.v26)})` : ''}.`)
  t.push(`Nationally, overhang is mainly ${main.natByUnits} by units; by value: ${main.natByValue}.`)
  if (comp.sector === 'residential') t.push(`Nationally the unsold completed residential stock is ${RES_MIX.condoApt.pct}% condominium & apartment (high-rise, ${fmt(RES_MIX.condoApt.units)} units) and ${RES_MIX.landed.pct}% landed (${fmt(RES_MIX.landed.units)} units: terrace ${fmt(RES_MIX.terrace.units)}, semi-detached ${fmt(RES_MIX.semiD.units)}, cluster ${fmt(RES_MIX.cluster.units)}); ${RES_MIX.other.pct}% is other types.`)
  return { state, comp, period: SOURCE.period, lines, allUnits, allValue, top3, myRank: myLine ? myLine.rank : null, myLine, natUnits: nat.c26, natValue: nat.v26, main, takeaways: t }
}

// ---- Word-compatible document (opens in Word; plain HTML so no extra software is needed) ----
const e = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export function reportHtml(r: Report): string {
  const th = 'style="border:1px solid #999;padding:5px 8px;background:#eee;text-align:left"', td = 'style="border:1px solid #999;padding:5px 8px"', tdr = 'style="border:1px solid #999;padding:5px 8px;text-align:right"'
  const hs = 'style="color:#1F3A5F;margin:18px 0 6px"'
  const a = (l: SectorLine) => `<tr${l.key === r.comp.sector ? ' style="background:#FFF4D6"' : ''}><td ${td}>${e(l.label)}</td><td ${tdr}>${fmt(l.c25)}</td><td ${tdr}>${fmt(l.c26)}</td><td ${tdr}>${l.change}</td><td ${tdr}>${rmm(l.v26)}</td><td ${tdr}>${l.natShare}</td><td ${tdr}>${l.rank ?? '–'}</td></tr>`
  const t = (l: TopLine) => `<tr${l.mine ? ' style="background:#FFF4D6"' : ''}><td ${td}>${l.rank}</td><td ${td}>${e(l.state)}</td><td ${tdr}>${fmt(l.c26)}</td><td ${tdr}>${l.change}</td><td ${tdr}>${rmm(l.v26)}</td><td ${tdr}>${l.natShare}</td></tr>`
  const mix = r.comp.sector === 'residential' ? `<h2 ${hs}>4. National mix of residential overhang (by type)</h2><table style="border-collapse:collapse"><tr><th ${th}>Type</th><th ${th}>Units</th><th ${th}>Share</th></tr>
    <tr><td ${td}>High-rise: condominium &amp; apartment</td><td ${tdr}>${fmt(RES_MIX.condoApt.units)}</td><td ${tdr}>${RES_MIX.condoApt.pct}%</td></tr>
    <tr><td ${td}>Landed: terraced house</td><td ${tdr}>${fmt(RES_MIX.terrace.units)}</td><td ${tdr}>${RES_MIX.terrace.pct}%</td></tr>
    <tr><td ${td}>Landed: semi-detached</td><td ${tdr}>${fmt(RES_MIX.semiD.units)}</td><td ${tdr}>${RES_MIX.semiD.pct}%</td></tr>
    <tr><td ${td}>Landed: cluster</td><td ${tdr}>${fmt(RES_MIX.cluster.units)}</td><td ${tdr}>${RES_MIX.cluster.pct}%</td></tr>
    <tr><td ${td}>Other residential types</td><td ${tdr}>${fmt(RES_MIX.other.units)}</td><td ${tdr}>${RES_MIX.other.pct}%</td></tr>
    <tr><td ${td}><b>Landed total</b></td><td ${tdr}><b>${fmt(RES_MIX.landed.units)}</b></td><td ${tdr}><b>${RES_MIX.landed.pct}%</b></td></tr></table>
    <p style="font-size:10pt;color:#555">NAPIC publishes this split for Malaysia as a whole. It does not publish it by state in this report, so no state-level landed / high-rise figure is shown. By price: ${RES_MIX.price.map(p => `${p.label} ${p.pct}% (${fmt(p.units)})`).join('; ')}.</p>` : ''
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>Overhang quick report</title></head>
<body style="font-family:Calibri,Arial,sans-serif;font-size:11pt">
<h1 style="color:#1F3A5F;margin-bottom:2px">Overhang Quick Report — ${e(r.state)}</h1>
<p style="margin:0;color:#555">Component: <b>${e(r.comp.label)}</b>${r.comp.note ? ` (${e(r.comp.note)})` : ''} · Period: ${r.period} · Source: ${e(SOURCE.publisher)}, ${e(SOURCE.title)}</p>
<p style="font-size:10pt;color:#555">Overhang = completed units (CCC issued) still unsold more than 9 months after launch. Figures are NAPIC&#39;s unsold completed units; values in RM.</p>
<h2 ${hs}>Key points</h2><ul>${r.takeaways.map(x => `<li>${e(x)}</li>`).join('')}</ul>
<h2 ${hs}>1. Overhang in ${e(r.state)} (all property types)</h2>
<table style="border-collapse:collapse"><tr><th ${th}>Property type</th><th ${th}>H1 2025 units</th><th ${th}>H1 2026 units</th><th ${th}>Change</th><th ${th}>Value H1 2026</th><th ${th}>Share of Malaysia</th><th ${th}>Rank of 16</th></tr>
${r.lines.map(a).join('')}
<tr><td ${td}><b>All types</b></td><td ${tdr}></td><td ${tdr}><b>${fmt(r.allUnits)}</b></td><td ${tdr}></td><td ${tdr}><b>${rmm(r.allValue)}</b></td><td ${tdr}></td><td ${tdr}></td></tr></table>
<h2 ${hs}>2. Top 3 states in Malaysia — ${e(r.comp.sector === 'residential' ? 'residential' : r.comp.label.toLowerCase())} overhang</h2>
<table style="border-collapse:collapse"><tr><th ${th}>#</th><th ${th}>State</th><th ${th}>Units H1 2026</th><th ${th}>vs H1 2025</th><th ${th}>Value</th><th ${th}>Share of Malaysia</th></tr>
${r.top3.map(t).join('')}${r.myLine && r.myRank! > 3 ? t(r.myLine) : ''}</table>
<p style="font-size:10pt;color:#555">Malaysia total: ${fmt(r.natUnits)} units, ${rmm(r.natValue)}.${r.myLine && r.myRank! > 3 ? ` ${e(r.state)} shown for comparison (rank ${r.myRank}).` : ''}</p>
<h2 ${hs}>3. Which component is the overhang mainly?</h2>
<ul><li>In ${e(r.state)}: ${r.main.byUnits ? `${e(r.main.byUnits.label)} is the largest by units (${fmt(r.main.byUnits.c26)})` : 'no overhang recorded'}${r.main.byValue ? `; ${e(r.main.byValue.label)} is the largest by value (${rmm(r.main.byValue.v26)})` : ''}.</li>
<li>Malaysia — by units: ${e(r.main.natByUnits)}.</li><li>Malaysia — by value: ${e(r.main.natByValue)}.</li></ul>
${mix}
<p style="font-size:9pt;color:#777;margin-top:16px">Prepared from NAPIC data (${e(SOURCE.url)}). For credit-paper use, check against the original NAPIC report. Totals may not add due to rounding.</p>
</body></html>`
}
