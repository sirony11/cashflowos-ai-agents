'use client'
import { useState, useTransition } from 'react'
import { computeShares, rm, toCents } from '@/lib/bill-math'
import { createBillAction, deleteBillAction, setPaidAction, updateBillAction } from './actions'
import type { Bill } from '@/lib/bills'

type U = { id: number; name: string }
type Who = { key: string; userId: number | null; name: string }
type Extra = { uid: number; label: string; amount: string; who: string[] }
type Res = { ok: boolean; message: string }

export function CalcLogo({ size = 44 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="555 calculator">
      <rect x="8" y="3" width="48" height="58" rx="8" fill="#2B2620" />
      <rect x="14" y="9" width="36" height="16" rx="3" fill="#CFE8D5" />
      <text x="46" y="22" textAnchor="end" fontFamily="monospace" fontWeight="700" fontSize="14" fill="#1E3A29">555</text>
      {[0, 1, 2].map(r => [0, 1, 2].map(c => <rect key={`${r}${c}`} x={14 + c * 12.5} y={30 + r * 10} width="9.5" height="7" rx="2" fill={c === 2 ? '#E4572E' : '#F3A712'} />))}
      <rect x="14" y="60" width="0" height="0" />
    </svg>
  )
}

let uid = 1
const today = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10)

export default function BillsBoard({ me, bills, users, openId }: { me: { id: number; name: string; role: string }; bills: Bill[]; users: U[]; openId: number | null }) {
  const [form, setForm] = useState<{ edit: Bill | null } | null>(null)
  const [open, setOpen] = useState<number | null>(openId)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()
  const canCreate = me.role !== 'viewer'
  const run = (fn: () => Promise<Res>, then?: () => void) => start(async () => {
    try { const r = await fn(); setMsg({ ok: r.ok, text: r.message }); if (r.ok) then?.() }
    catch (e: any) { setMsg({ ok: false, text: e?.message || 'Something went wrong.' }) }
  })
  const owed = bills.reduce((s, b) => s + b.people.filter(p => p.user_id === me.id && !p.is_payer && !p.paid_at).reduce((t, p) => t + p.food_cents + p.extra_cents, 0), 0)

  return (
    <div>
      <div className="bl-head"><CalcLogo /><div><h1 className="ph" style={{ margin: 0 }}>555</h1><p className="cap" style={{ margin: 0 }}>Split a meal bill, fairly.</p></div></div>
      <p className="bl-note">🔒 Each bill is private: only the people at that meal can see it. It is <b>deleted automatically once everyone has paid</b>, and the person who paid is told.</p>
      {owed > 0 ? <p className="bl-owe">You still owe <b>{rm(owed)}</b> across your bills below.</p> : null}
      {msg ? <div className={`adm-msg ${msg.ok ? 'ok' : 'bad'}`} onClick={() => setMsg(null)}>{msg.text}</div> : null}
      {canCreate && !form ? <button className="btn" style={{ marginBottom: 14 }} onClick={() => setForm({ edit: null })}>+ New bill</button> : null}
      {form ? <BillForm key={form.edit?.id ?? 'new'} me={me} users={users} edit={form.edit} pending={pending} onCancel={() => setForm(null)}
        onSave={input => run(() => form.edit ? updateBillAction(form.edit.id, input) : createBillAction(input), () => setForm(null))} /> : null}

      {bills.length === 0 && !form ? <p className="cap">No bills yet. When you pay for a team meal, tap <b>+ New bill</b>.</p> : null}
      <div className="bl-list">
        {bills.map(b => {
          const total = b.food_cents + b.extras.reduce((s, x) => s + x.amount_cents, 0)
          const owing = b.people.filter(p => !p.is_payer), settled = owing.filter(p => p.paid_at).length
          const mineLine = b.people.find(p => p.user_id === me.id)
          const iPaid = b.created_by === me.id, manage = iPaid
          const locked = owing.some(p => p.paid_at)
          return (
            <article key={b.id} className={`bl-card${settled === owing.length && owing.length ? ' done' : ''}`}>
              <button className="bl-sum" onClick={() => setOpen(open === b.id ? null : b.id)} aria-expanded={open === b.id}>
                <span><b>{b.title}</b><small>{b.bill_date} · paid by {b.payer_name}</small></span>
                <span className="bl-amt"><b>{rm(total)}</b><small>{owing.length ? `${settled}/${owing.length} settled` : 'solo'}</small></span>
              </button>
              {mineLine && !mineLine.is_payer ? <p className={`bl-mine${mineLine.paid_at ? ' ok' : ''}`}>{mineLine.paid_at ? '✅ You paid' : '💸 You owe'} <b>{rm(mineLine.food_cents + mineLine.extra_cents)}</b> to {b.payer_name}</p> : null}
              {open === b.id ? (
                <div className="bl-detail">
                  <div style={{ overflowX: 'auto' }}>
                    <table className="bl-tbl">
                      <thead><tr><th>Person</th><th>🍽️ Food<small>shared by all {b.people.length}</small></th><th>➕ Extras</th><th>Total</th><th>Paid?</th></tr></thead>
                      <tbody>
                        {b.people.map(p => {
                          const mine = p.user_id === me.id, can = !p.is_payer && (mine || manage)
                          const ex = b.extras.filter(x => x.people.includes(p.id)).map(x => x.label)
                          return (
                            <tr key={p.id} className={mine ? 'me' : ''}>
                              <td data-label="Person">{p.name}{p.user_id == null ? <small> · guest</small> : null}{p.is_payer ? <small> · paid the bill</small> : null}</td>
                              <td data-label="Food">{rm(p.food_cents)}</td>
                              <td data-label="Extras">{p.extra_cents ? <>{rm(p.extra_cents)}<small>{ex.join(', ')}</small></> : '—'}</td>
                              <td data-label="Total"><b>{rm(p.food_cents + p.extra_cents)}</b></td>
                              <td data-label="Paid?">
                                {p.is_payer ? '✅' : can ? (
                                  <button className={`bl-paid${p.paid_at ? ' on' : ''}`} disabled={pending} onClick={() => run(() => setPaidAction(p.id, !p.paid_at))}>{p.paid_at ? '✅ Paid' : 'Mark paid'}</button>
                                ) : p.paid_at ? '✅' : '⬜'}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                      <tfoot><tr><td>Bill total</td><td>{rm(b.food_cents)}</td><td>{rm(b.extras.reduce((s, x) => s + x.amount_cents, 0))}</td><td><b>{rm(total)}</b></td><td /></tr></tfoot>
                    </table>
                  </div>
                  {b.pay_to ? <p className="bl-payto">🏦 <b>Pay to:</b> {b.pay_to}</p> : null}
                  {b.extras.length ? <p className="cap" style={{ margin: '6px 0 0' }}>Extras: {b.extras.map(x => `${x.label} ${rm(x.amount_cents)} (÷${x.people.length})`).join(' · ')}</p> : null}
                  {manage ? (
                    <div className="btnrow" style={{ marginTop: 10 }}>
                      <button className="btn ghost" disabled={locked} title={locked ? 'Someone has paid — amounts are locked' : ''} onClick={() => setForm({ edit: b })}>✏️ Edit</button>
                      <button className="btn ghost" disabled={pending} onClick={() => { if (confirm(`Delete "${b.title}"?`)) run(() => deleteBillAction(b.id)) }}>🗑 Delete</button>
                      {locked ? <span className="cap" style={{ margin: 0 }}>Amounts are locked because someone has paid.</span> : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </article>
          )
        })}
      </div>
    </div>
  )
}

function BillForm({ me, users, edit, pending, onCancel, onSave }: {
  me: { id: number; name: string }; users: U[]; edit: Bill | null; pending: boolean; onCancel: () => void
  onSave: (v: { title: string; date: string; food: string; payTo: string; people: { userId: number | null; name: string }[]; extras: { label: string; amount: string; who: number[] }[] }) => void
}) {
  const initPeople: Who[] = edit
    ? edit.people.map(p => ({ key: p.user_id != null ? `u${p.user_id}` : `g${uid++}`, userId: p.user_id, name: p.name }))
    : [{ key: `u${me.id}`, userId: me.id, name: me.name }]
  const [title, setTitle] = useState(edit?.title ?? '')
  const [date, setDate] = useState(edit?.bill_date ?? today())
  const [food, setFood] = useState(edit ? String(edit.food_cents / 100) : '')
  const [people, setPeople] = useState<Who[]>(initPeople)
  const [extras, setExtras] = useState<Extra[]>(edit ? edit.extras.map(x => ({
    uid: uid++, label: x.label, amount: String(x.amount_cents / 100),
    who: x.people.map(pid => initPeople[edit.people.findIndex(p => p.id === pid)]?.key).filter(Boolean),
  })) : [])
  const [payTo, setPayTo] = useState(edit?.pay_to ?? (typeof window !== 'undefined' ? localStorage.getItem('bill-pay-to') ?? '' : ''))
  const [guest, setGuest] = useState('')
  const [find, setFind] = useState('')

  const has = (k: string) => people.some(p => p.key === k)
  const toggleUser = (u: U) => has(`u${u.id}`)
    ? (setPeople(p => p.filter(x => x.key !== `u${u.id}`)), setExtras(e => e.map(x => ({ ...x, who: x.who.filter(k => k !== `u${u.id}`) }))))
    : setPeople(p => [...p, { key: `u${u.id}`, userId: u.id, name: u.name }])
  const addGuest = () => { const n = guest.trim(); if (n) { setPeople(p => [...p, { key: `g${uid++}`, userId: null, name: n }]); setGuest('') } }
  const removeKey = (k: string) => { setPeople(p => p.filter(x => x.key !== k)); setExtras(e => e.map(x => ({ ...x, who: x.who.filter(w => w !== k) }))) }
  const toggleWho = (id: number, key: string) => setExtras(e => e.map(x => (x.uid === id ? { ...x, who: x.who.includes(key) ? x.who.filter(k => k !== key) : [...x.who, key] } : x)))
  const patch = (id: number, p: Partial<Extra>) => setExtras(e => e.map(x => (x.uid === id ? { ...x, ...p } : x)))

  const foodC = food.trim() ? toCents(food) : 0
  const ex = extras.map(x => ({ cents: toCents(x.amount) ?? 0, who: x.who.map(k => people.findIndex(p => p.key === k)).filter(i => i >= 0) }))
  const calc = computeShares(foodC ?? 0, people.length, ex)
  const guests = people.filter(p => p.userId == null)
  const shownUsers = users.filter(u => u.name.toLowerCase().includes(find.trim().toLowerCase()))
  const bad = foodC === null || extras.some(x => x.amount.trim() && toCents(x.amount) === null)

  return (
    <form className="adm-panel bl-form" onSubmit={e => {
      e.preventDefault()
      try { localStorage.setItem('bill-pay-to', payTo.trim()) } catch {}
      onSave({ title, date, food, payTo, people: people.map(p => ({ userId: p.userId, name: p.name })),
        extras: extras.map(x => ({ label: x.label, amount: x.amount, who: x.who.map(k => people.findIndex(p => p.key === k)).filter(i => i >= 0) })) })
    }}>
      <h2 className="adm-h2" style={{ margin: 0 }}>{edit ? 'Edit bill' : 'New bill'} <small className="cap">· you paid it first</small></h2>
      <label>What was the meal?<input value={title} maxLength={80} required onChange={e => setTitle(e.target.value)} placeholder="e.g. Ah Meng Chicken Rice, team dinner" /></label>
      <div className="bl-row">
        <label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
        <label>🍽️ Food total (RM)<input inputMode="decimal" value={food} onChange={e => setFood(e.target.value)} placeholder="shared by everyone" /></label>
      </div>

      <label>🏦 Pay to (account) <input value={payTo} maxLength={200} onChange={e => setPayTo(e.target.value)} placeholder="e.g. Maybank 1234 5678 9012 · Edmund Tay (or DuitNow no.)" /></label>
      <small className="cap" style={{ marginTop: -6 }}>Sent to the people at this meal in their Telegram message. Remembered for next time.</small>

      <span className="food-label">Who shared the meal? ({people.length})</span>
      <input type="search" value={find} onChange={e => setFind(e.target.value)} placeholder="🔍 Find a colleague…" aria-label="Find a colleague" />
      <div className="bl-chips">
        {shownUsers.map(u => <button type="button" key={u.id} className={`bl-chip${has(`u${u.id}`) ? ' on' : ''}`} aria-pressed={has(`u${u.id}`)} onClick={() => toggleUser(u)}>{has(`u${u.id}`) ? '✓ ' : ''}{u.name}{u.id === me.id ? ' (me)' : ''}</button>)}
      </div>
      <div className="bl-row">
        <input value={guest} maxLength={40} onChange={e => setGuest(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addGuest() } }} placeholder="Add a guest who isn't a user (no Telegram)" />
        <button type="button" className="btn ghost" onClick={addGuest} disabled={!guest.trim()}>+ Add guest</button>
      </div>
      {guests.length ? <div className="bl-chips">{guests.map(g => <span key={g.key} className="bl-chip on guest">{g.name} <button type="button" onClick={() => removeKey(g.key)} aria-label={`Remove ${g.name}`}>✕</button></span>)}</div> : null}

      <span className="food-label">➕ Extras shared by only some people (e.g. whisky)</span>
      {extras.map(x => (
        <div key={x.uid} className="bl-extra">
          <div className="bl-row">
            <input value={x.label} maxLength={40} onChange={e => patch(x.uid, { label: e.target.value })} placeholder="Extra, e.g. Whisky" />
            <input inputMode="decimal" value={x.amount} onChange={e => patch(x.uid, { amount: e.target.value })} placeholder="RM" style={{ maxWidth: 110 }} />
            <button type="button" className="btn ghost" onClick={() => setExtras(e => e.filter(y => y.uid !== x.uid))} aria-label="Remove this extra">🗑</button>
          </div>
          <div className="bl-chips">
            {people.map(p => <button type="button" key={p.key} className={`bl-chip sm${x.who.includes(p.key) ? ' on' : ''}`} aria-pressed={x.who.includes(p.key)}
              onClick={() => toggleWho(x.uid, p.key)}>{x.who.includes(p.key) ? '✓ ' : ''}{p.name}</button>)}
            <button type="button" className="bl-link" onClick={() => patch(x.uid, { who: people.map(p => p.key) })}>All</button>
            <button type="button" className="bl-link" onClick={() => patch(x.uid, { who: [] })}>None</button>
          </div>
          <small className="cap">Shared by {x.who.length}{x.who.length && toCents(x.amount) ? ` → ${rm(Math.ceil((toCents(x.amount) ?? 0) / x.who.length))} each` : ''}. Tap names to include or leave out.</small>
        </div>
      ))}
      <button type="button" className="btn ghost" onClick={() => setExtras(e => [...e, { uid: uid++, label: '', amount: '', who: people.map(p => p.key) }])}>+ Add an extra</button>

      {people.length && calc.grand > 0 ? (
        <div style={{ overflowX: 'auto' }}>
          <table className="bl-tbl">
            <thead><tr><th>Person</th><th>🍽️ Food<small>÷ {people.length}</small></th><th>➕ Extras</th><th>Total</th></tr></thead>
            <tbody>{people.map((p, i) => <tr key={p.key}><td data-label="Person">{p.name}{i === 0 && p.userId === me.id ? <small> · paid</small> : null}</td><td data-label="Food">{rm(calc.food[i])}</td><td data-label="Extras">{calc.extra[i] ? rm(calc.extra[i]) : '—'}</td><td data-label="Total"><b>{rm(calc.total[i])}</b></td></tr>)}</tbody>
            <tfoot><tr><td>Bill total</td><td>{rm(foodC ?? 0)}</td><td>{rm(ex.reduce((s, e) => s + e.cents, 0))}</td><td><b>{rm(calc.grand)}</b></td></tr></tfoot>
          </table>
        </div>
      ) : <p className="cap">Enter the amounts to see each person&apos;s share.</p>}
      <p className="cap" style={{ margin: 0 }}>Colleagues with Telegram are told their share (and where to pay) when you save; guests are not. Add service charge and SST into the amounts.</p>
      <div className="btnrow">
        <button className="btn" disabled={pending || bad || !title.trim() || !people.length || calc.grand <= 0}>{edit ? 'Save changes' : 'Save & tell everyone'}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
