'use client'
import { useState } from 'react'
import { COMPONENTS, RES_MIX, STATES, buildReport, type CompKey } from '@/lib/overhang-report'
import { SOURCE } from '@/lib/napic-overhang'

const fmt = (n: number) => n.toLocaleString('en-MY')
const rmm = (n: number | null) => (n === null ? 'n/a' : n >= 1000 ? `RM ${(n / 1000).toFixed(2)} bil` : `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} mil`)

export default function ResearchBoard() {
  const [state, setState] = useState<string | null>(null)
  const [comp, setComp] = useState<CompKey>('residential')
  const r = state ? buildReport(state, comp) : null
  return (
    <div>
      <h1 className="ph" style={{ marginBottom: 4 }}>📊 Research</h1>
      <p className="cap" style={{ margin: '0 0 12px' }}>Overhang quick report for a credit write-up. Pick the <b>state</b> of the project and the <b>property type</b>. Source: {SOURCE.publisher}, {SOURCE.title}.</p>

      <span className="food-label">1 · Project state</span>
      <div className="bl-chips" style={{ marginBottom: 12 }}>
        {STATES.map(s => <button key={s} type="button" className={`bl-chip${state === s ? ' on' : ''}`} onClick={() => setState(s)}>{s}</button>)}
      </div>
      <span className="food-label">2 · Product / component</span>
      <div className="bl-chips" style={{ marginBottom: 14 }}>
        {COMPONENTS.map(c => <button key={c.key} type="button" className={`bl-chip${comp === c.key ? ' on' : ''}`} onClick={() => setComp(c.key)} title={c.note}>{c.label}</button>)}
      </div>

      {!r ? <p className="cap">👆 Tap a state to see the report.</p> : (
        <div className="adm-panel rs-report">
          <div className="rs-head">
            <div><h2 className="adm-h2" style={{ margin: 0 }}>{r.state}</h2><small className="cap">{r.comp.label}{r.comp.note ? ` (${r.comp.note})` : ''} · {r.period}</small></div>
            <a className="btn" href={`/research/report?state=${encodeURIComponent(r.state)}&comp=${r.comp.key}`}>⬇ Download Word report</a>
          </div>

          <ul className="rs-points">{r.takeaways.map((t, i) => <li key={i}>{t}</li>)}</ul>

          <h3 className="rs-h">1 · Overhang in {r.state}</h3>
          <div style={{ overflowX: 'auto' }}>
            <table className="bl-tbl rs-tbl">
              <thead><tr><th>Property type</th><th>H1 2025</th><th>H1 2026</th><th>Change</th><th>Value</th><th>% of Malaysia</th><th>Rank /16</th></tr></thead>
              <tbody>
                {r.lines.map(l => (
                  <tr key={l.key} className={l.key === r.comp.sector ? 'me' : ''}>
                    <td>{l.label}</td><td>{fmt(l.c25)}</td><td><b>{fmt(l.c26)}</b></td><td>{l.change}</td><td>{rmm(l.v26)}</td><td>{l.natShare}</td><td>{l.rank ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td>All types</td><td></td><td><b>{fmt(r.allUnits)}</b></td><td></td><td><b>{rmm(r.allValue)}</b></td><td></td><td></td></tr></tfoot>
            </table>
          </div>
          <small className="cap">Units of completed property unsold for more than 9 months (overhang).</small>

          <h3 className="rs-h">2 · Top 3 states in Malaysia — {r.comp.sector === 'residential' ? 'residential' : r.comp.label.toLowerCase()}</h3>
          <div style={{ overflowX: 'auto' }}>
            <table className="bl-tbl rs-tbl">
              <thead><tr><th>#</th><th>State</th><th>Units</th><th>vs H1 2025</th><th>Value</th><th>% of Malaysia</th></tr></thead>
              <tbody>
                {[...r.top3, ...(r.myLine && r.myRank! > 3 ? [r.myLine] : [])].map(t => (
                  <tr key={t.state} className={t.mine ? 'me' : ''}><td>{t.rank}</td><td>{t.state}</td><td><b>{fmt(t.c26)}</b></td><td>{t.change}</td><td>{rmm(t.v26)}</td><td>{t.natShare}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <small className="cap">Malaysia: {fmt(r.natUnits)} units, {rmm(r.natValue)}.</small>

          <h3 className="rs-h">3 · Which component is the overhang mainly?</h3>
          <ul className="rs-points">
            <li><b>{r.state}:</b> {r.main.byUnits ? `${r.main.byUnits.label} by units (${fmt(r.main.byUnits.c26)})` : 'no overhang recorded'}{r.main.byValue ? `; ${r.main.byValue.label} by value (${rmm(r.main.byValue.v26)})` : ''}.</li>
            <li><b>Malaysia, by units:</b> {r.main.natByUnits}.</li>
            <li><b>Malaysia, by value:</b> {r.main.natByValue}.</li>
          </ul>
          {r.comp.sector === 'residential' ? (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table className="bl-tbl rs-tbl">
                  <thead><tr><th>Residential type (Malaysia)</th><th>Units</th><th>Share</th></tr></thead>
                  <tbody>
                    <tr className={r.comp.key === 'highrise' ? 'me' : ''}><td>High-rise: condominium &amp; apartment</td><td>{fmt(RES_MIX.condoApt.units)}</td><td>{RES_MIX.condoApt.pct}%</td></tr>
                    <tr className={r.comp.key === 'landed' ? 'me' : ''}><td>Landed: terrace</td><td>{fmt(RES_MIX.terrace.units)}</td><td>{RES_MIX.terrace.pct}%</td></tr>
                    <tr className={r.comp.key === 'landed' ? 'me' : ''}><td>Landed: semi-detached</td><td>{fmt(RES_MIX.semiD.units)}</td><td>{RES_MIX.semiD.pct}%</td></tr>
                    <tr className={r.comp.key === 'landed' ? 'me' : ''}><td>Landed: cluster</td><td>{fmt(RES_MIX.cluster.units)}</td><td>{RES_MIX.cluster.pct}%</td></tr>
                    <tr><td>Other residential</td><td>{fmt(RES_MIX.other.units)}</td><td>{RES_MIX.other.pct}%</td></tr>
                  </tbody>
                  <tfoot><tr><td>Landed total</td><td><b>{fmt(RES_MIX.landed.units)}</b></td><td><b>{RES_MIX.landed.pct}%</b></td></tr></tfoot>
                </table>
              </div>
              <p className="rs-warn">⚠️ NAPIC publishes the landed / high-rise split for <b>Malaysia as a whole</b>, not by state. The state figures above are all residential together.</p>
            </>
          ) : null}
          <p className="cap" style={{ marginTop: 10 }}>For credit-paper use, check the numbers against the original NAPIC report: <a href={SOURCE.url} target="_blank" rel="noreferrer">napic.jpph.gov.my</a>.</p>
        </div>
      )}
    </div>
  )
}
