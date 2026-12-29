// Re-run when NAPIC publishes a new half-year report: npm i pdfjs-dist@4 in a scratch folder, put the report PDF at ../h1-2026.pdf, find the Tables XX–XXIV pages, run, then paste into lib/napic-overhang.ts.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import fs from 'fs'
const doc = await getDocument({ data: new Uint8Array(fs.readFileSync('../h1-2026.pdf')), useSystemFonts: true }).promise
const SECTORS = { residential: 82, shop: 83, soho: 84, serviced: 85, industrial: 86 }
const norm = s => s.replace(/\s+/g, ' ').replace(/^W\.? ?P\.? ?/, 'WP ').trim()
const num = s => (/^-?[\d,]+(\.\d+)?$/.test(s) ? Number(s.replace(/,/g, '')) : null)
const out = {}
for (const [key, n] of Object.entries(SECTORS)) {
  const page = await doc.getPage(n); const tc = await page.getTextContent()
  const items = tc.items.filter(i => i.str.trim()).map(i => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5] }))
  const rows = []; for (const it of items.sort((a, b) => b.y - a.y || a.x - b.x)) { const r = rows.find(r => Math.abs(r.y - it.y) <= 2); r ? r.it.push(it) : rows.push({ y: it.y, it: [it] }) }
  rows.sort((a, b) => b.y - a.y); rows.forEach(r => r.it.sort((a, b) => a.x - b.x))
  const states = {}; let cur = null
  for (const r of rows) {
    const st = r.it.find(i => i.x < 100 && /^(Malaysia|W\.? ?P\.?|Selangor|Johor|Pulau Pinang|Perak|Negeri Sembilan|Melaka|Kedah|Pahang|Terengganu|Kelantan|Perlis|Sabah|Sarawak)/.test(i.s) && !/Unsold|Value|Units|Overview/.test(i.s))
    if (st) { cur = norm(st.s); states[cur] = states[cur] || {}; continue }
    const lab = r.it.find(i => /^Unsold Units$/.test(i.s)); const val = r.it.find(i => /^Value \(RM Million\)$/.test(i.s))
    if (cur && lab) { const nums = r.it.filter(i => i.x > lab.x + 40).map(i => num(i.s)).filter(v => v !== null); states[cur].units = nums }
    if (cur && val) { const nums = r.it.filter(i => i.x > val.x + 40).map(i => num(i.s)); states[cur].value = nums.slice(0, 2) }
  }
  out[key] = states
}
// shape + validate
const res = {}; const problems = []
for (const [k, st] of Object.entries(out)) {
  res[k] = {}
  for (const [s, d] of Object.entries(st)) {
    if (!d.units || d.units.length !== 6) { problems.push(`${k} ${s} units=${JSON.stringify(d.units)}`); continue }
    const [c25, c26, u25, u26, n25, n26] = d.units
    res[k][s] = { c25, c26, u25, u26, n25, n26, v25: d.value?.[0] ?? null, v26: d.value?.[1] ?? null }
  }
  const names = Object.keys(res[k]).filter(s => s !== 'Malaysia')
  const sum = f => names.reduce((a, s) => a + res[k][s][f], 0)
  console.log(k.padEnd(11), 'states', names.length, '| completed26 sum', sum('c26'), 'vs Malaysia', res[k].Malaysia?.c26, '| completed25 sum', sum('c25'), 'vs', res[k].Malaysia?.c25, '| value26 sum', Math.round(sum('v26') * 100) / 100, 'vs', res[k].Malaysia?.v26)
}
console.log('problems', problems)
fs.writeFileSync('../overhang.json', JSON.stringify(res, null, 1))
