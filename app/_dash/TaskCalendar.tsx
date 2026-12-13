'use client'
import Link from 'next/link'
import { useMemo, useState } from 'react'

export type CalItem = { id: number; date: string; client: string; who: string; whoId: number; type: string; overdue: boolean }
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']

export default function TaskCalendar({ items, today, showWho }: { items: CalItem[]; today: string; showWho: boolean }) {
  const [ym, setYm] = useState(today.slice(0, 7))
  const [pick, setPick] = useState(today)
  const byDate = useMemo(() => {
    const m: Record<string, CalItem[]> = {}
    for (const it of items) (m[it.date] ??= []).push(it)
    return m
  }, [items])
  const [y, mo] = ym.split('-').map(Number)
  const first = new Date(Date.UTC(y, mo - 1, 1))
  const lead = (first.getUTCDay() + 6) % 7            // weeks start Monday
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate()
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)]
  const shift = (d: number) => { const t = new Date(Date.UTC(y, mo - 1 + d, 1)); setYm(t.toISOString().slice(0, 7)) }
  const list = byDate[pick] ?? []

  return (
    <section className="dash-card">
      <div className="dash-head">
        <h2>{MONTHS[mo - 1]} {y}</h2>
        <span className="cal-nav">
          <button onClick={() => shift(-1)} aria-label="Previous month">‹</button>
          <button onClick={() => { setYm(today.slice(0, 7)); setPick(today) }}>Today</button>
          <button onClick={() => shift(1)} aria-label="Next month">›</button>
        </span>
      </div>
      <div className="cal-grid">
        {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => <span key={d} className="cal-dow">{d}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={i} />
          const its = byDate[d] ?? []
          const late = its.some(x => x.overdue)
          return (
            <button key={d} onClick={() => setPick(d)}
              className={`cal-day${d === today ? ' today' : ''}${d === pick ? ' pick' : ''}${its.length ? ' has' : ''}`}>
              {Number(d.slice(8))}
              {its.length > 0 && <span className={`cal-dot${late ? ' late' : ''}`}>{its.length}</span>}
            </button>
          )
        })}
      </div>
      <div className="cal-list">
        <b>Due {new Date(pick + 'T00:00:00Z').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })}</b>
        {list.length === 0 ? <p className="cap">Nothing due.</p> : list.map(x => (
          <Link key={x.id} href={`/team/${x.whoId}`} className={`cal-item${x.overdue ? ' late' : ''}`}>
            <span>{x.client}</span><span className="cap">{x.type}{showWho ? ` · ${x.who}` : ''}</span>
          </Link>
        ))}
      </div>
    </section>
  )
}
