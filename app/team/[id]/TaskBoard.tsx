'use client'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { addTaskAction, deleteTaskAction, moveStageAction, setChecklistAction, setDueAction, setOcAction } from '../actions'

type Kind = 'paper' | 'side' | 'drawdown'
type TaskType = { key: string; label: string; kind: Kind; default_days: number }
type CheckItem = { key: string; label: string; state: 'pending' | 'done' | 'na' }
type Row = {
  id: number; client: string; notes: string | null; type: string; typeLabel: string
  stage: string; stageLabel: string; stages: { key: string; label: string }[]
  start_date: string; due_date: string; done_at: string | null
  daysOpen: number; daysInStage: number; daysLeft: number
  status: 'done' | 'overdue' | 'due_soon' | 'on_track'
  history: { at: string; to: string; by: string }[]
  kind: Kind
  checklist: CheckItem[] | null
  oc_date?: string | null
}

const STATUS_TEXT = (r: Row) =>
  r.status === 'done' ? 'Done'
    : r.status === 'overdue' ? `Overdue ${-r.daysLeft}d`
      : r.daysLeft === 0 ? 'Due today'
        : `${r.daysLeft}d left`

const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10)
}
const nice = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })

export default function TaskBoard(p: { memberId: number; editable: boolean; types: TaskType[]; today: string; rows: Row[]; showingDone: boolean }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [adding, setAdding] = useState(false)
  const [pending, start] = useTransition()
  const [filter, setFilter] = useState<'all' | Kind>('all')

  const run = (fn: () => Promise<{ ok: boolean; message: string }>, then?: () => void) =>
    start(async () => {
      try { const r = await fn(); setMsg({ ok: r.ok, text: r.message }); if (r.ok) then?.() }
      catch (e: any) { setMsg({ ok: false, text: e?.message || 'Something went wrong.' }) }
    })

  const kindOf = (k: string) => p.types.find(t => t.key === k)?.kind
  const shown = p.rows.filter(r => filter === 'all' || kindOf(r.type) === filter)
  const open = p.rows.filter(r => !r.done_at)

  return (
    <div>
      <p className="cap">
        {open.length} open · <b style={{ color: 'var(--rust)' }}>{open.filter(r => r.status === 'overdue').length} overdue</b> · {open.filter(r => r.status === 'due_soon').length} due within 2 days
      </p>

      <div className="adm-tabs">
        {(['all', 'paper', 'side', 'drawdown'] as const).map(f => (
          <button key={f} className={`adm-tab${filter === f ? ' on' : ''}`} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f === 'paper' ? 'Credit papers' : f === 'side' ? 'Side tasks' : 'Loan drawdowns'}
          </button>
        ))}
        <Link className="adm-tab" href={p.showingDone ? `/team/${p.memberId}` : `/team/${p.memberId}?done=1`} style={{ textDecoration: 'none' }}>
          {p.showingDone ? 'Hide done' : 'Show done'}
        </Link>
        {p.editable ? <button className="btn" style={{ marginLeft: 'auto' }} onClick={() => setAdding(v => !v)}>{filter === 'drawdown' ? '+ Add drawdown' : '+ Add task'}</button> : null}
      </div>

      {msg ? <div className={`adm-msg ${msg.ok ? 'ok' : 'bad'}`} onClick={() => setMsg(null)}>{msg.text}</div> : null}
      {adding ? <AddForm {...p} key={filter} startKind={filter === 'all' ? undefined : filter} pending={pending} onAdd={(v) => run(() => addTaskAction({ assigneeId: p.memberId, ...v }), () => setAdding(false))} /> : null}

      {shown.length === 0 ? <p className="cap">No tasks here.</p> : null}
      <div className="tt-list">
        {shown.map(r => <TaskCard key={r.id} r={r} editable={p.editable} pending={pending} run={run} />)}
      </div>
    </div>
  )
}

function AddForm(p: { types: TaskType[]; today: string; pending: boolean; startKind?: Kind; onAdd: (v: { type: string; client: string; dueDate: string; notes: string }) => void }) {
  const [type, setType] = useState((p.startKind && p.types.find(t => t.kind === p.startKind)?.key) || p.types[0]?.key || '')
  const days = (k: string) => p.types.find(t => t.key === k)?.default_days ?? 7
  const isDD = (k: string) => p.types.find(t => t.key === k)?.kind === 'drawdown'
  const [due, setDue] = useState(isDD(type) ? '' : addDays(p.today, days(type)))
  const [client, setClient] = useState('')
  const [notes, setNotes] = useState('')
  return (
    <form className="adm-panel" onSubmit={e => { e.preventDefault(); p.onAdd({ type, client, dueDate: due, notes }) }}>
      <h3>New task</h3>
      <div className="adm-fields">
        <label>Type
          <select value={type} onChange={e => { setType(e.target.value); setDue(isDD(e.target.value) ? '' : addDays(p.today, days(e.target.value))) }}>
            <optgroup label="Credit papers">{p.types.filter(t => t.kind === 'paper').map(t => <option key={t.key} value={t.key}>{t.label}</option>)}</optgroup>
            <optgroup label="Side tasks">{p.types.filter(t => t.kind === 'side').map(t => <option key={t.key} value={t.key}>{t.label}</option>)}</optgroup>
            <optgroup label="Loan drawdowns">{p.types.filter(t => t.kind === 'drawdown').map(t => <option key={t.key} value={t.key}>{t.label}</option>)}</optgroup>
          </select>
        </label>
        <label>Client code / nickname
          <input value={client} onChange={e => setClient(e.target.value)} placeholder="e.g. A-017 or ABC Mfg" maxLength={40} />
        </label>
        <label>{isDD(type) ? 'Drawdown due date' : 'Due date'}
          <input type="date" value={due} min={p.today} required={isDD(type)} onChange={e => setDue(e.target.value)} />
        </label>
      </div>
      <label className="adm-fields" style={{ marginTop: 10 }}>
        <input style={{ flex: 1 }} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Notes (optional)" />
      </label>
      {isDD(type) ? (
        <p className="cap" style={{ margin: '8px 0 0', fontSize: 12 }}>
          🔔 Telegram reminder every Monday with the days left; daily once it is 7 days or less. Checklist: solicitor, valuation, feasibility, account opening.
        </p>
      ) : null}
      <p className="cap" style={{ margin: '8px 0 12px', fontSize: 12 }}>⚠️ No full client names, IC or account numbers — use your client code.</p>
      <button className="btn" disabled={p.pending || !client.trim() || (isDD(type) && !due)}>{isDD(type) ? 'Add drawdown' : 'Add task'}</button>
    </form>
  )
}

function TaskCard({ r, editable, pending, run }: {
  r: Row; editable: boolean; pending: boolean
  run: (fn: () => Promise<{ ok: boolean; message: string }>, then?: () => void) => void
}) {
  const [showHist, setShowHist] = useState(false)
  const [editDue, setEditDue] = useState(false)
  const [due, setDue] = useState(r.due_date)
  const idx = r.stages.findIndex(s => s.key === r.stage)
  const next = r.stages[idx + 1]

  return (
    <div className={`tt-card s-${r.status}`}>
      <div className="tt-top">
        <div>
          <div className="tt-client">{r.client}</div>
          <div className="cap" style={{ margin: 0 }}>{r.typeLabel}{r.notes ? ` · ${r.notes}` : ''}</div>
        </div>
        <span className={`tt-pill ${r.status}`}>{STATUS_TEXT(r)}</span>
      </div>

      <div className="tt-steps" aria-label={`Stage: ${r.stageLabel}`}>
        {r.stages.map((s, i) => (
          <span key={s.key} className={`tt-step${i < idx ? ' past' : ''}${i === idx ? ' now' : ''}`} title={s.label}>
            <i />{i === idx ? <b>{s.label}</b> : null}
          </span>
        ))}
      </div>

      <div className="tt-meta">
        {r.kind === 'drawdown' && !r.done_at ? (
          <span style={{ fontWeight: 700, color: r.daysLeft < 0 ? 'var(--rust)' : r.daysLeft <= 7 ? 'var(--honey)' : 'var(--ink)' }}>
            🏦 {r.daysLeft < 0 ? `${-r.daysLeft} day${r.daysLeft === -1 ? "" : "s"} past drawdown date` : r.daysLeft === 0 ? 'Drawdown today' : `${r.daysLeft} days to drawdown`}
          </span>
        ) : null}
        <span>⏱ Day {r.daysOpen + 1} since start ({nice(r.start_date)})</span>
        <span>📍 {r.daysInStage} day{r.daysInStage === 1 ? '' : 's'} in this stage</span>
        <span>📅 Due {nice(r.due_date)}</span>
      </div>

      {!r.done_at || r.oc_date ? <OcBox r={r} editable={editable} pending={pending} run={run} /> : null}

      {r.checklist?.length ? <Checklist r={r} editable={editable} pending={pending} run={run} /> : null}

      {editable ? (
        <div className="btnrow" style={{ flexWrap: 'wrap', marginTop: 10 }}>
          {next ? (
            <button className="btn" disabled={pending} onClick={() => run(() => moveStageAction(r.id, next.key))}>
              {next.key === 'done' ? '✅ Mark done' : `Next: ${next.label} →`}
            </button>
          ) : null}
          <select className="tt-select" value={r.stage} disabled={pending} onChange={e => run(() => moveStageAction(r.id, e.target.value))}>
            {r.stages.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          {editDue ? (
            <>
              <input className="tt-select" type="date" value={due} onChange={e => setDue(e.target.value)} />
              <button className="btn ghost" disabled={pending} onClick={() => run(() => setDueAction(r.id, due), () => setEditDue(false))}>Save date</button>
            </>
          ) : <button className="btn ghost" onClick={() => setEditDue(true)}>Change due date</button>}
          <button className="btn ghost" onClick={() => setShowHist(v => !v)}>{showHist ? 'Hide history' : 'History'}</button>
          <button className="btn ghost" disabled={pending} onClick={() => { if (confirm(`Delete the ${r.client} task?`)) run(() => deleteTaskAction(r.id)) }}>🗑</button>
        </div>
      ) : (
        <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => setShowHist(v => !v)}>{showHist ? 'Hide history' : 'History'}</button>
      )}

      {showHist ? (
        <ul className="tt-hist">
          {r.history.map((h, i) => <li key={i}><b>{h.at}</b> → {h.to}{h.by ? ` · ${h.by}` : ''}</li>)}
        </ul>
      ) : null}
    </div>
  )
}

function OcBox({ r, editable, pending, run }: {
  r: Row; editable: boolean; pending: boolean
  run: (fn: () => Promise<{ ok: boolean; message: string }>, then?: () => void) => void
}) {
  const [edit, setEdit] = useState(false)
  const [d, setD] = useState(r.oc_date ?? '')
  const today = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10)
  const left = r.oc_date ? Math.round((Date.parse(r.oc_date) - Date.parse(today)) / 864e5) : null
  if (!r.oc_date && !editable) return null
  return (
    <div className="oc-box">
      {r.oc_date ? (
        <span className={`oc-when${left !== null && left <= 5 ? ' soon' : ''}`}>
          🏛 Organisation Committee: <b>{nice(r.oc_date)}</b>
          {left === null ? null : left < 0 ? ` (passed)` : left === 0 ? ' (today)' : ` (${left} day${left === 1 ? '' : 's'})`}
        </span>
      ) : <span className="cap" style={{ margin: 0 }}>🏛 Not set for Organisation Committee</span>}
      {editable ? (edit ? (
        <span className="oc-edit">
          <input className="tt-select" type="date" min={today} value={d} onChange={e => setD(e.target.value)} />
          <button className="btn" disabled={pending || !d} onClick={() => run(() => setOcAction(r.id, d), () => setEdit(false))}>Save &amp; notify</button>
          <button className="btn ghost" onClick={() => setEdit(false)}>Cancel</button>
        </span>
      ) : (
        <span className="oc-edit">
          <button className="btn ghost" onClick={() => { setD(r.oc_date ?? ''); setEdit(true) }}>{r.oc_date ? 'Change OC date' : '🏛 Set OC date'}</button>
          {r.oc_date ? <button className="btn ghost" disabled={pending} onClick={() => {
            const why = prompt(`Remove ${r.client} from the OC on ${nice(r.oc_date!)}? Your admin and team lead will be told.\n\nReason (optional):`)
            if (why !== null) run(() => setOcAction(r.id, null, why.trim() || undefined))
          }}>Remove OC date</button> : null}
        </span>
      )) : null}
    </div>
  )
}

function Checklist({ r, editable, pending, run }: {
  r: Row; editable: boolean; pending: boolean
  run: (fn: () => Promise<{ ok: boolean; message: string }>) => void
}) {
  const list = r.checklist ?? []
  const settled = list.filter(c => c.state !== 'pending').length
  return (
    <div className="dd-check">
      <div className="dd-check-head">Checklist <span className="cap" style={{ margin: 0 }}>· {settled}/{list.length} settled</span></div>
      {list.map(c => (
        <div key={c.key} className={`dd-item s-${c.state}`}>
          <span className="dd-label">{c.state === 'done' ? '✅' : c.state === 'na' ? '➖' : '⬜'} {c.label}</span>
          {editable ? (
            <span className="dd-opts">
              <button className={`dd-opt${c.state === 'done' ? ' on' : ''}`} disabled={pending}
                onClick={() => run(() => setChecklistAction(r.id, c.key, c.state === 'done' ? 'pending' : 'done'))}>✓ Done</button>
              <button className={`dd-opt${c.state === 'na' ? ' on' : ''}`} disabled={pending}
                onClick={() => run(() => setChecklistAction(r.id, c.key, c.state === 'na' ? 'pending' : 'na'))}>N/A</button>
            </span>
          ) : <span className="cap" style={{ margin: 0 }}>{c.state === 'done' ? 'Done' : c.state === 'na' ? 'Not applicable' : 'Pending'}</span>}
        </div>
      ))}
    </div>
  )
}
