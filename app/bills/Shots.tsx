'use client'
import { useState } from 'react'
import { rm } from '@/lib/bill-math'
import { approveShotsAction, bumpShotsAction, createShotTabAction, deleteShotTabAction, shotsPaidAction } from './actions'
import type { ShotTab } from '@/lib/shots'

type U = { id: number; name: string }
type Res = { ok: boolean; message: string }
type Run = (fn: () => Promise<Res>, then?: () => void) => void
const today = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10)

export function ShotForm({ me, users, pending, run, onClose }: { me: { id: number }; users: U[]; pending: boolean; run: Run; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(today())
  const [price, setPrice] = useState('')
  const [payTo, setPayTo] = useState(typeof window !== 'undefined' ? localStorage.getItem('bill-pay-to') ?? '' : '')
  const [ids, setIds] = useState<number[]>([])
  const [q, setQ] = useState('')
  const list = users.filter(u => u.id !== me.id && u.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <form className="adm-panel bl-form" onSubmit={e => { e.preventDefault(); try { localStorage.setItem('bill-pay-to', payTo.trim()) } catch {} run(() => createShotTabAction({ title, date, price, payTo, userIds: ids }), onClose) }}>
      <h2 className="adm-h2" style={{ margin: 0 }}>🥃 New shots <small className="cap">· you pay, they tap their shots</small></h2>
      <label>What was the session?<input value={title} maxLength={80} required onChange={e => setTitle(e.target.value)} placeholder="e.g. Whisky night, Friday" /></label>
      <div className="bl-row">
        <label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
        <label>Price per shot (RM)<input inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} placeholder="18.00" required /></label>
      </div>
      <label>🏦 Pay to (account)<input value={payTo} maxLength={200} onChange={e => setPayTo(e.target.value)} placeholder="Maybank 1234 5678 · Edmund Tay / DuitNow" /></label>
      <span className="food-label">Who is in? ({ids.length})</span>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Find a colleague…" />
      <div className="bl-chips">
        {list.map(u => { const on = ids.includes(u.id); return <button type="button" key={u.id} className={`bl-chip${on ? ' on' : ''}`} onClick={() => setIds(cur => (cur.includes(u.id) ? cur.filter(i => i !== u.id) : [...cur, u.id]))}>{on ? '✓ ' : ''}{u.name}</button> })}
      </div>
      <p className="cap" style={{ margin: 0 }}>Each person is told on Telegram, taps <b>+</b>/<b>−</b> for their shots, then you approve the final number.</p>
      <div className="btnrow">
        <button className="btn" disabled={pending || !ids.length || !title.trim() || !price}>Open the tab &amp; tell everyone</button>
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
      </div>
    </form>
  )
}

export function ShotList({ me, tabs, pending, run, openId }: { me: { id: number }; tabs: ShotTab[]; pending: boolean; run: Run; openId: number | null }) {
  const [open, setOpen] = useState<number | null>(openId)
  if (!tabs.length) return null
  return (
    <div className="bl-list" style={{ marginBottom: 14 }}>
      {tabs.map(t => {
        const host = t.created_by === me.id
        const total = t.people.reduce((s, p) => s + p.shots, 0)
        const settled = t.people.filter(p => p.approved && p.paid_at).length
        return (
          <article key={t.id} className="bl-card shots">
            <button className="bl-sum" onClick={() => setOpen(open === t.id ? null : t.id)} aria-expanded={open === t.id}>
              <span><b>🥃 {t.title}</b><small>{t.tab_date} · host {t.host_name} · {rm(t.price_cents)} a shot</small></span>
              <span className="bl-amt"><b>{total} shots · {rm(total * t.price_cents)}</b><small>{settled}/{t.people.length} settled</small></span>
            </button>
            {open === t.id ? (
              <div className="bl-detail">
                {t.people.map(p => {
                  const mine = p.user_id === me.id
                  const amt = p.shots * t.price_cents
                  return (
                    <div key={p.id} className={`bl-shotrow${mine ? ' me' : ''}`}>
                      <span className="bl-shotname">{p.name}{mine ? ' (me)' : ''}</span>
                      <span className="bl-stepper">
                        <button type="button" disabled={pending || p.approved || p.shots === 0 || !(mine || host)} onClick={() => run(() => bumpShotsAction(p.id, -1))} aria-label="One less shot">−</button>
                        <b>{p.shots}</b>
                        <button type="button" disabled={pending || p.approved || !(mine || host)} onClick={() => run(() => bumpShotsAction(p.id, 1))} aria-label="One more shot">+</button>
                      </span>
                      <span className="bl-shotamt">{rm(amt)}</span>
                      <span className="bl-shotact">
                        {host ? (
                          p.approved
                            ? <button className="bl-paid on" disabled={pending || (!!p.paid_at && p.shots > 0)} onClick={() => run(() => approveShotsAction(p.id, false))}>{p.paid_at && p.shots > 0 ? '✅ Paid' : '✓ Approved · undo'}</button>
                            : <button className="bl-paid" disabled={pending} onClick={() => run(() => approveShotsAction(p.id, true))}>Approve</button>
                        ) : p.approved ? '✓ Approved' : '⏳ Waiting for host'}
                        {p.approved && !p.paid_at && (mine || host) ? <button className="bl-paid" disabled={pending} onClick={() => run(() => shotsPaidAction(p.id))}>Shots paid</button> : null}
                        {!host && p.approved && p.paid_at ? ' · ✅ Paid' : null}
                      </span>
                    </div>
                  )
                })}
                {t.pay_to ? <p className="bl-payto">🏦 <b>Pay to:</b> {t.pay_to}</p> : null}
                {host ? <div className="btnrow" style={{ marginTop: 10 }}><button className="btn ghost" disabled={pending} onClick={() => { if (confirm(`Delete "${t.title}"?`)) run(() => deleteShotTabAction(t.id)) }}>🗑 Delete</button></div> : null}
                <p className="cap" style={{ margin: '8px 0 0' }}>{host ? 'Check each count, tap Approve, then they can mark Shots paid.' : 'Tap + / − for your shots. Once the host approves, tap Shots paid after you pay.'}</p>
              </div>
            ) : null}
          </article>
        )
      })}
    </div>
  )
}
