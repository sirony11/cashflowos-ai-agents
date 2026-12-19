'use client'
import { useState, useTransition } from 'react'
import { computeShares, rm, toCents } from '@/lib/bill-math'
import { createBillAction, deleteBillAction, setPaidAction, updateBillAction } from './actions'
import type { Bill } from '@/lib/bills'
import type { ShotTab } from '@/lib/shots'
import { ShotForm, ShotList } from './Shots'

type U = { id: number; name: string }
type Who = { key: string; userId: number | null; name: string }
type Receipt = { uid: number; label: string; amount: string; who: Who[] }
type Res = { ok: boolean; message: string }
const MAX = 3

export function CalcLogo({ size = 44 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="555 calculator">
      <rect x="8" y="3" width="48" height="58" rx="8" fill="#2B2620" />
      <rect x="14" y="9" width="36" height="16" rx="3" fill="#CFE8D5" />
      <text x="46" y="22" textAnchor="end" fontFamily="monospace" fontWeight="700" fontSize="14" fill="#1E3A29">555</text>
      {[0, 1, 2].map(r => [0, 1, 2].map(c => <rect key={`${r}${c}`} x={14 + c * 12.5} y={30 + r * 10} width="9.5" height="7" rx="2" fill={c === 2 ? '#E4572E' : '#F3A712'} />))}
    </svg>
  )
}

let uid = 1
const today = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10)
const guestKey = (n: string) => 'g' + n.trim().toLowerCase()

export default function BillsBoard({ me, bills, users, openId, shotTabs, openShotId }: { me: { id: number; name: string; role: string }; bills: Bill[]; users: U[]; openId: number | null; shotTabs: ShotTab[]; openShotId: number | null }) {
  const [form, setForm] = useState<{ edit: Bill | null } | null>(null)
  const [open, setOpen] = useState<number | null>(openId)
  const [shotForm, setShotForm] = useState(false)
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
      <div className="bl-note">
        <p>🔒 <b>+ New bill</b> — private to the people at that meal. <b>Deleted automatically once everyone has paid</b>, and the person who paid is told.</p>
        <p>🥃 <b>+ New shots</b> — private to the host and the people in it. <b>Live for 45 minutes</b> (the host can close it earlier). Deleted once everyone has settled, with a summary sent to the host.</p>
      </div>
      {owed > 0 ? <p className="bl-owe">You still owe <b>{rm(owed)}</b> across your bills below.</p> : null}
      {msg ? <div className={`adm-msg ${msg.ok ? 'ok' : 'bad'}`} onClick={() => setMsg(null)}>{msg.text}</div> : null}
      {canCreate && !form && !shotForm ? <div className="btnrow" style={{ marginBottom: 14 }}><button className="btn" onClick={() => setForm({ edit: null })}>+ New bill</button><button className="btn" onClick={() => setShotForm(true)}>+ New shots 🥃</button></div> : null}
      {shotForm ? <ShotForm me={me} users={users} pending={pending} run={run} onClose={() => setShotForm(false)} /> : null}
      <ShotList me={me} tabs={shotTabs} pending={pending} run={run} openId={openShotId} />
      {form ? <BillForm key={form.edit?.id ?? 'new'} me={me} users={users} edit={form.edit} pending={pending} onCancel={() => setForm(null)}
        onSave={input => run(() => form.edit ? updateBillAction(form.edit.id, input) : createBillAction(input), () => setForm(null))} /> : null}

      {bills.length === 0 && shotTabs.length === 0 && !form && !shotForm ? <p className="cap">No bills yet. When you pay for a team meal, tap <b>+ New bill</b>, or <b>+ New shots 🥃</b> for a drinks tab.</p> : null}
      <div className="bl-list">
        {bills.map(b => {
          const calc = computeShares(0, b.people.length, b.receipts.map(r => ({ cents: r.amount_cents, who: r.people.map(pid => b.people.findIndex(p => p.id === pid)) })))
          const total = calc.grand
          const owing = b.people.filter(p => !p.is_payer), settled = owing.filter(p => p.paid_at).length
          const mineLine = b.people.find(p => p.user_id === me.id)
          const iPaid = b.created_by === me.id
          const locked = owing.some(p => p.paid_at)
          return (
            <article key={b.id} className={`bl-card${settled === owing.length && owing.length ? ' done' : ''}`}>
              <button className="bl-sum" onClick={() => setOpen(open === b.id ? null : b.id)} aria-expanded={open === b.id}>
                <span><b>{b.title}</b><small>{b.bill_date} · paid by {b.payer_name} · {b.receipts.length} receipt{b.receipts.length === 1 ? '' : 's'}</small></span>
                <span className="bl-amt"><b>{rm(total)}</b><small>{owing.length ? `${settled}/${owing.length} settled` : 'solo'}</small></span>
              </button>
              {mineLine && !mineLine.is_payer ? <p className={`bl-mine${mineLine.paid_at ? ' ok' : ''}`}>{mineLine.paid_at ? '✅ You paid' : '💸 You owe'} <b>{rm(mineLine.food_cents + mineLine.extra_cents)}</b> to {b.payer_name}</p> : null}
              {open === b.id ? (
                <div className="bl-detail">
                  <div style={{ overflowX: 'auto' }}>
                    <table className="bl-tbl">
                      <thead><tr><th>Person</th>{b.receipts.map(r => <th key={r.id}>🧾 {r.label}<small>{rm(r.amount_cents)} ÷ {r.people.length}</small></th>)}<th>Total</th><th>Paid?</th></tr></thead>
                      <tbody>
                        {b.people.map((p, i) => {
                          const mine = p.user_id === me.id, can = !p.is_payer && (mine || iPaid)
                          return (
                            <tr key={p.id} className={mine ? 'me' : ''}>
                              <td data-label="Person">{p.name}{p.user_id == null ? <small> · guest</small> : null}{p.is_payer ? <small> · paid the bill</small> : null}</td>
                              {b.receipts.map((r, k) => <td key={r.id} data-label={r.label}>{calc.byExtra[k][i] ? rm(calc.byExtra[k][i]) : '—'}</td>)}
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
                      <tfoot><tr><td>Bill total</td>{b.receipts.map(r => <td key={r.id}>{rm(r.amount_cents)}</td>)}<td><b>{rm(total)}</b></td><td /></tr></tfoot>
                    </table>
                  </div>
                  {b.pay_to ? <p className="bl-payto">🏦 <b>Pay to:</b> {b.pay_to}</p> : null}
                  {iPaid ? (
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
  onSave: (v: { title: string; date: string; payTo: string; people: { userId: number | null; name: string }[]; receipts: { label: string; amount: string; who: number[] }[] }) => void
}) {
  const meWho: Who = { key: `u${me.id}`, userId: me.id, name: me.name }
  const whoOf = (p: Bill['people'][number]): Who => ({ key: p.user_id != null ? `u${p.user_id}` : guestKey(p.name), userId: p.user_id, name: p.name })
  const [title, setTitle] = useState(edit?.title ?? '')
  const [date, setDate] = useState(edit?.bill_date ?? today())
  const [payTo, setPayTo] = useState(edit?.pay_to ?? (typeof window !== 'undefined' ? localStorage.getItem('bill-pay-to') ?? '' : ''))
  const [receipts, setReceipts] = useState<Receipt[]>(edit
    ? edit.receipts.map(r => ({ uid: uid++, label: r.label, amount: String(r.amount_cents / 100), who: r.people.map(pid => edit.people.find(p => p.id === pid)!).filter(Boolean).map(whoOf) }))
    : [{ uid: uid++, label: '', amount: '', who: [meWho] }])

  const patch = (id: number, f: (r: Receipt) => Receipt) => setReceipts(rs => rs.map(r => (r.uid === id ? f(r) : r)))

  // everyone on any receipt, in order of first appearance
  const pool: Who[] = []
  for (const r of receipts) for (const w of r.who) if (!pool.some(p => p.key === w.key)) pool.push(w)
  const idx = (k: string) => pool.findIndex(p => p.key === k)
  const parsed = receipts.map(r => ({ cents: toCents(r.amount), who: r.who.map(w => idx(w.key)) }))
  const calc = computeShares(0, pool.length, parsed.map(p => ({ cents: p.cents ?? 0, who: p.who })))
  const bad = parsed.some(p => p.cents === null || p.cents <= 0 || !p.who.length) || !pool.length

  return (
    <form className="adm-panel bl-form" onSubmit={e => {
      e.preventDefault()
      try { localStorage.setItem('bill-pay-to', payTo.trim()) } catch {}
      onSave({ title, date, payTo, people: pool.map(p => ({ userId: p.userId, name: p.name })),
        receipts: receipts.map(r => ({ label: r.label, amount: r.amount, who: r.who.map(w => idx(w.key)) })) })
    }}>
      <h2 className="adm-h2" style={{ margin: 0 }}>{edit ? 'Edit bill' : 'New bill'} <small className="cap">· you paid it first</small></h2>
      <label>What was the meal?<input value={title} maxLength={80} required onChange={e => setTitle(e.target.value)} placeholder="e.g. Team dinner, Friday" /></label>
      <div className="bl-row">
        <label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
        <label>🏦 Pay to (account)<input value={payTo} maxLength={200} onChange={e => setPayTo(e.target.value)} placeholder="Maybank 1234 5678 · Edmund Tay / DuitNow" /></label>
      </div>
      <small className="cap" style={{ marginTop: -6 }}>The account is sent to the people at this meal in their Telegram message, and remembered for next time.</small>

      {receipts.map((r, n) => (
        <ReceiptCard key={r.uid} n={n} r={r} users={users} me={meWho} first={receipts[0]}
          onLabel={v => patch(r.uid, x => ({ ...x, label: v }))} onAmount={v => patch(r.uid, x => ({ ...x, amount: v }))}
          onWho={who => patch(r.uid, x => ({ ...x, who }))}
          onRemove={receipts.length > 1 ? () => setReceipts(rs => rs.filter(x => x.uid !== r.uid)) : undefined} />
      ))}
      {receipts.length < MAX
        ? <button type="button" className="btn ghost" onClick={() => setReceipts(rs => [...rs, { uid: uid++, label: '', amount: '', who: [meWho] }])}>+ Add receipt {receipts.length + 1} of {MAX}</button>
        : <small className="cap">Maximum {MAX} receipts per bill.</small>}

      {pool.length && calc.grand > 0 ? (
        <>
          <span className="food-label">What each person pays you</span>
          <div style={{ overflowX: 'auto' }}>
            <table className="bl-tbl">
              <thead><tr><th>Person</th>{receipts.map((r, n) => <th key={r.uid}>🧾 {r.label.trim() || `Receipt ${n + 1}`}<small>{rm(parsed[n].cents ?? 0)} ÷ {r.who.length}</small></th>)}<th>Total</th></tr></thead>
              <tbody>{pool.map((p, i) => (
                <tr key={p.key}><td data-label="Person">{p.name}{p.userId === me.id ? <small> · paid the bill</small> : null}{p.userId == null ? <small> · guest</small> : null}</td>
                  {receipts.map((r, n) => <td key={r.uid} data-label={r.label.trim() || `Receipt ${n + 1}`}>{calc.byExtra[n][i] ? rm(calc.byExtra[n][i]) : '—'}</td>)}
                  <td data-label="Total"><b>{rm(calc.total[i])}</b></td></tr>
              ))}</tbody>
              <tfoot><tr><td>Bill total</td>{parsed.map((p, n) => <td key={n}>{rm(p.cents ?? 0)}</td>)}<td><b>{rm(calc.grand)}</b></td></tr></tfoot>
            </table>
          </div>
        </>
      ) : <p className="cap">Enter each receipt&apos;s amount and who shared it to see what each person pays.</p>}
      <p className="cap" style={{ margin: 0 }}>Colleagues with Telegram are told what they owe (and where to pay) when you save; guests are not. Put service charge and SST into the receipt amounts.</p>
      <div className="btnrow">
        <button className="btn" disabled={pending || bad || !title.trim()}>{edit ? 'Save changes' : 'Save & tell everyone'}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function ReceiptCard({ n, r, users, me, first, onLabel, onAmount, onWho, onRemove }: {
  n: number; r: Receipt; users: U[]; me: Who; first: Receipt
  onLabel: (v: string) => void; onAmount: (v: string) => void; onWho: (w: Who[]) => void; onRemove?: () => void
}) {
  const [guest, setGuest] = useState('')
  const left = users.filter(u => !r.who.some(w => w.key === `u${u.id}`))
  const addGuest = () => {
    const name = guest.trim(); if (!name || r.who.some(w => w.key === guestKey(name))) return
    onWho([...r.who, { key: guestKey(name), userId: null, name }]); setGuest('')
  }
  return (
    <div className="bl-receipt">
      <div className="bl-row">
        <b className="bl-rno">🧾 Receipt {n + 1}</b>
        {onRemove ? <button type="button" className="btn ghost" style={{ marginLeft: 'auto' }} onClick={onRemove} aria-label={`Remove receipt ${n + 1}`}>🗑</button> : null}
      </div>
      <div className="bl-row">
        <label>Name (optional)<input value={r.label} maxLength={40} onChange={e => onLabel(e.target.value)} placeholder={n === 0 ? 'e.g. Restaurant' : 'e.g. Whisky bar'} /></label>
        <label style={{ maxWidth: 150 }}>Amount (RM)<input inputMode="decimal" value={r.amount} onChange={e => onAmount(e.target.value)} placeholder="0.00" /></label>
      </div>
      <span className="food-label">Who shared this receipt? ({r.who.length})</span>
      <div className="bl-chips">
        {r.who.map(w => <span key={w.key} className={`bl-chip on${w.userId == null ? ' guest' : ''}`}>{w.name}{w.userId === me.userId ? ' (me)' : ''}{w.userId == null ? ' · guest' : ''} <button type="button" onClick={() => onWho(r.who.filter(x => x.key !== w.key))} aria-label={`Remove ${w.name}`}>✕</button></span>)}
      </div>
      <div className="bl-row">
        <select className="tt-select" value="" aria-label={`Add a colleague to receipt ${n + 1}`} onChange={e => { const u = users.find(x => x.id === Number(e.target.value)); if (u) onWho([...r.who, { key: `u${u.id}`, userId: u.id, name: u.name }]) }}>
          <option value="">+ Add a colleague…</option>
          {left.map(u => <option key={u.id} value={u.id}>{u.name}{u.id === me.userId ? ' (me)' : ''}</option>)}
        </select>
        {n > 0 && first.who.length ? <button type="button" className="bl-link" onClick={() => onWho([...first.who])}>Same people as receipt 1</button> : null}
      </div>
      <div className="bl-row">
        <input value={guest} maxLength={40} onChange={e => setGuest(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addGuest() } }} placeholder="Add a guest (not a user, no Telegram)" />
        <button type="button" className="btn ghost" onClick={addGuest} disabled={!guest.trim()}>+ Add guest</button>
      </div>
    </div>
  )
}
