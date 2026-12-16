'use client'
import { useState, useTransition } from 'react'
import { addBayAction, bookAction, cancelBookingAction, releaseAction, removeBayAction, setBayOwnerAction, unreleaseAction } from './actions'

type Bay = { id: number; label: string; owner_id: number | null; owner_name: string | null }
type Rel = { bay_id: number; day: string }
type Bk = { bay_id: number; day: string; booked_by: number; booker_name: string }
type U = { id: number; name: string }
type Light = 'green' | 'orange' | 'red' | 'grey'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const nice = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' })

export default function ParkingBoard(p: {
  me: { id: number; role: string }; today: string; first: string; last: string; initialDay: string
  bays: Bay[]; releases: Rel[]; bookings: Bk[]; users: U[]
}) {
  const [ym, setYm] = useState(p.initialDay.slice(0, 7))
  const [day, setDay] = useState(p.initialDay)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()
  const [newLabel, setNewLabel] = useState('')
  const [newOwner, setNewOwner] = useState('')
  const canAct = p.me.role !== 'viewer'
  const isAdmin = p.me.role === 'admin'

  const run = (fn: () => Promise<{ ok: boolean; message: string }>, then?: () => void) =>
    start(async () => {
      try { const r = await fn(); setMsg({ ok: r.ok, text: r.message }); if (r.ok) then?.() }
      catch (e: any) { setMsg({ ok: false, text: e?.message || 'Something went wrong.' }) }
    })

  const relSet = new Set(p.releases.map(r => `${r.bay_id}|${r.day}`))
  const bkMap = new Map(p.bookings.map(b => [`${b.bay_id}|${b.day}`, b]))
  // A bay is only free on a date its OWNER has freed. No owner assigned = grey (can't be booked).
  const light = (b: Bay, d: string): Light =>
    b.owner_id == null ? 'grey' : bkMap.has(`${b.id}|${d}`) ? 'orange' : relSet.has(`${b.id}|${d}`) ? 'green' : 'red'

  const [y, mo] = ym.split('-').map(Number)
  const lead = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7
  const dim = new Date(Date.UTC(y, mo, 0)).getUTCDate()
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)]
  const shift = (n: number) => { const t = new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7); if (t >= p.first.slice(0, 7) && t <= p.last.slice(0, 7)) setYm(t) }
  const counts = (d: string) => {
    let g = 0, o = 0
    for (const b of p.bays) { const l = light(b, d); if (l === 'green') g++; else if (l === 'orange') o++ }
    return { g, o }
  }

  const short = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' })
  const past = day < p.today
  const dow = (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7
  const weekDays = [0, 1, 2, 3, 4].map(i => addDays(day, i - dow)).filter(d => d >= p.today)
  const myBays = p.bays.filter(b => b.owner_id === p.me.id)
  const myBookingToday = p.bookings.find(b => b.day === day && b.booked_by === p.me.id)
  const bays = [...p.bays].sort((a, b) => {
    const rank = (x: Bay) => (x.owner_id === p.me.id ? 0 : light(x, day) === 'green' ? 1 : light(x, day) === 'orange' ? 2 : light(x, day) === 'red' ? 3 : 4)
    return rank(a) - rank(b) || a.label.localeCompare(b.label, undefined, { numeric: true })
  })
  const visible = bays.filter(b => light(b, day) !== 'red' || b.owner_id === p.me.id || isAdmin)
  const tally = { green: 0, orange: 0, red: 0, grey: 0 }
  for (const b of p.bays) tally[light(b, day)]++

  return (
    <div className="pk">
      <h1 className="ph">🅿️ Reserved parking</h1>
      <p className="cap">A bay is free ONLY on the dates its owner frees. Owners: tap a date, then "free it". Everyone else can book that bay for that date only. One booking per bay, one bay per person per day.</p>
      <p className="tt-legend"><i className="pk-light green" /> Available <i className="pk-light orange" /> Booked</p>
      {msg ? <div className={`adm-msg ${msg.ok ? 'ok' : 'bad'}`} onClick={() => setMsg(null)}>{msg.text}</div> : null}

      <div className="pk-grid">
        <section className="dash-card">
          <div className="dash-head">
            <h2>{MONTHS[mo - 1]} {y}</h2>
            <span className="cal-nav">
              <button onClick={() => shift(-1)} aria-label="Previous month">‹</button>
              <button onClick={() => { setYm(p.today.slice(0, 7)); setDay(p.today) }}>Today</button>
              <button onClick={() => shift(1)} aria-label="Next month">›</button>
            </span>
          </div>
          <div className="cal-grid">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d} className="cal-dow">{d}</span>)}
            {cells.map((d, i) => {
              if (!d) return <span key={i} />
              const c = p.bays.length ? counts(d) : { g: 0, o: 0 }
              return (
                <button key={d} onClick={() => setDay(d)} className={`cal-day pk-day${d === p.today ? ' today' : ''}${d === day ? ' pick' : ''}${d < p.today ? ' pk-past' : ''}`}>
                  {Number(d.slice(8))}
                  <span className="pk-dots">
                    {c.g > 0 ? <i className="pk-light green sm" title={`${c.g} available`} /> : null}
                    {c.o > 0 ? <i className="pk-light orange sm" title={`${c.o} booked`} /> : null}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="cap" style={{ margin: '8px 0 0', fontSize: 12 }}>Dots under a date: 🟢 a bay is available · 🟠 a bay is booked.</p>
        </section>

        <section className="dash-card">
          <div className="dash-head"><h2>{nice(day)}</h2></div>
          <p className="pk-tally">
            <span><i className="pk-light green" /> {tally.green} available</span>
            <span><i className="pk-light orange" /> {tally.orange} booked</span>
            {tally.grey ? <span><i className="pk-light grey" /> {tally.grey} no owner</span> : null}
          </p>
          {myBookingToday ? <p className="pk-mine">✅ You have <b>{p.bays.find(b => b.id === myBookingToday.bay_id)?.label}</b> on this day.</p> : null}

          {canAct && !past && myBays.length > 0 ? (
            <div className="pk-owner">
              <b>Your bay{myBays.length > 1 ? 's' : ''}: {myBays.map(b => b.label).join(', ')}</b>
              <span className="cap" style={{ margin: 0 }}>Not coming in? Free it so colleagues can park.</span>
              {weekDays.length > 1 ? (
                <button className="btn ghost" disabled={pending} onClick={() => run(async () => {
                  let last = { ok: true, message: '' }
                  for (const b of myBays) last = await releaseAction(b.id, weekDays)
                  return last
                })}>Free {myBays.length > 1 ? 'all my bays' : 'my bay'} for the rest of this week (Mon–Fri)</button>
              ) : null}
            </div>
          ) : null}

          {p.bays.length === 0 ? <p className="cap">No parking bays have been set up yet.{canAct ? ' Add yours below.' : ''}</p> : null}
          {p.bays.length > 0 && tally.green + tally.orange === 0 ? <p className="cap">No bays are free on this date yet.</p> : null}
          <div className="pk-bays">
            {visible.map(b => {
              const l = light(b, day), bk = bkMap.get(`${b.id}|${day}`)
              const mine = b.owner_id === p.me.id
              return (
                <div key={b.id} className={`pk-bay ${l}${mine ? ' mine' : ''}`}>
                  <i className={`pk-light ${l} lg`} aria-hidden />
                  <div className="pk-info">
                    <b>{b.label}{mine ? ' · yours' : ''}</b>
                    <span className="cap" style={{ margin: 0 }}>Owner: {b.owner_name ?? 'not assigned'}</span>
                    <span className={`pk-status ${l}`}>
                      {l === 'green' ? 'Available' : l === 'orange' ? <>Booked by <b>{bk?.booker_name}</b></> : l === 'grey' ? (isAdmin ? 'No owner yet — assign one below' : 'No owner assigned yet') : (mine ? 'Not freed — keeping it for you' : `Not freed by ${b.owner_name}`)}
                    </span>
                  </div>
                  <div className="pk-act">
                    {canAct && !past ? (
                      l === 'green' && !mine ? <button className="btn" disabled={pending || !!myBookingToday} title={myBookingToday ? 'You already have a bay this day' : ''}
                        onClick={() => run(() => bookAction(b.id, day))}>Book</button>
                      : l === 'green' && mine && b.owner_id != null ? <button className="btn ghost" disabled={pending} onClick={() => run(() => unreleaseAction(b.id, day))}>Take it back</button>
                      : l === 'red' && (mine || isAdmin) ? <button className="btn ghost" disabled={pending} onClick={() => run(() => releaseAction(b.id, [day]))}>{mine ? `I\'m not coming ${short(day)} — free it` : `Free it for ${short(day)}`}</button>
                      : l === 'orange' && bk && (bk.booked_by === p.me.id || isAdmin) ? <button className="btn ghost" disabled={pending} onClick={() => { if (confirm('Cancel this booking?')) run(() => cancelBookingAction(b.id, day)) }}>Cancel booking</button>
                      : null
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
          {past ? <p className="cap">This date has passed — view only.</p> : null}
          {!canAct ? <p className="cap">You have view-only access.</p> : null}
        </section>
      </div>

      {canAct ? (
        <section className="dash-card" style={{ marginTop: 18 }}>
          <div className="dash-head"><h2>{isAdmin ? 'Manage bays' : 'My bay'}</h2></div>
          <form className="adm-fields" onSubmit={e => { e.preventDefault(); run(() => addBayAction(newLabel, isAdmin ? Number(newOwner) : p.me.id), () => { setNewLabel(''); setNewOwner('') }) }}>
            <label>Bay label<input value={newLabel} maxLength={20} onChange={e => setNewLabel(e.target.value)} placeholder="e.g. B2-045" /></label>
            {isAdmin ? <label>Owner
              <select value={newOwner} onChange={e => setNewOwner(e.target.value)}>
                <option value="" disabled>Choose the owner…</option>
                {p.users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </label> : null}
            <button className="btn" disabled={pending || !newLabel.trim() || (isAdmin && !newOwner)}>{isAdmin ? 'Add bay' : 'Add my bay'}</button>
          </form>
          <ul className="pk-manage">
            {(isAdmin ? p.bays : myBays).map(b => (
              <li key={b.id}><b>{b.label}</b>{isAdmin ? <select className="tt-select" value={b.owner_id ?? ''} disabled={pending} aria-label={`Owner of ${b.label}`}
                  onChange={e => run(() => setBayOwnerAction(b.id, e.target.value ? Number(e.target.value) : null))}>
                  <option value="">— choose owner —</option>
                  {p.users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select> : null}
                <button className="btn ghost" disabled={pending} onClick={() => { if (confirm(`Remove bay ${b.label}? Its bookings are deleted too.`)) run(() => removeBayAction(b.id)) }}>Remove</button></li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
