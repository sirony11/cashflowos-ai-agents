'use client'
import { useState, useTransition } from 'react'
import { addTeam, deleteTeam, renameTeam, setTypeDays } from './actions'

type Team = { id: number; name: string; count: number }
type TaskType = { key: string; label: string; kind: string; default_days: number }

export default function AdminTeams({ teams, types }: { teams: Team[]; types: TaskType[] }) {
  const [name, setName] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<{ ok: boolean; message: string }>, then?: () => void) =>
    start(async () => {
      try { const r = await fn(); setMsg({ ok: r.ok, text: r.message }); if (r.ok) then?.() }
      catch (e: any) { setMsg({ ok: false, text: e?.message || 'Something went wrong.' }) }
    })

  return (
    <div>
      <h2 className="adm-h2">Teams</h2>
      {msg ? <div className={`adm-msg ${msg.ok ? 'ok' : 'bad'}`} onClick={() => setMsg(null)}>{msg.text}</div> : null}
      <div className="adm-panel" style={{ marginTop: 0 }}>
        {teams.length === 0 ? <p className="cap" style={{ marginTop: 0 }}>No teams yet. Add your 5 teams, then open each person&apos;s card above to put them in a team.</p> : null}
        {teams.map(t => <TeamRow key={t.id} t={t} pending={pending} run={run} />)}
        <form className="adm-fields" style={{ marginTop: 10 }} onSubmit={e => { e.preventDefault(); run(() => addTeam(name), () => setName('')) }}>
          <input placeholder="New team name, e.g. Team 1 – SME North" value={name} onChange={e => setName(e.target.value)} style={{ flex: 1 }} />
          <button className="btn" disabled={pending || !name.trim()}>+ Add team</button>
        </form>
      </div>

      <h2 className="adm-h2">Default timelines</h2>
      <div className="adm-panel" style={{ marginTop: 0 }}>
        <p className="cap" style={{ marginTop: 0 }}>Days from start to due date, filled in automatically when a task is added (can be changed per task).</p>
        {types.map(t => <TypeRow key={t.key} t={t} pending={pending} run={run} />)}
      </div>
    </div>
  )
}

function TeamRow({ t, pending, run }: { t: Team; pending: boolean; run: (fn: () => Promise<{ ok: boolean; message: string }>) => void }) {
  const [v, setV] = useState(t.name)
  return (
    <div className="adm-fields" style={{ alignItems: 'center', marginBottom: 8 }}>
      <input value={v} onChange={e => setV(e.target.value)} style={{ flex: 1 }} />
      <span className="cap" style={{ margin: 0, minWidth: 70 }}>{t.count} people</span>
      <button className="btn ghost" disabled={pending || v === t.name} onClick={() => run(() => renameTeam(t.id, v))}>Rename</button>
      <button className="btn ghost" disabled={pending} onClick={() => { if (confirm(`Delete ${t.name}? Its members will have no team.`)) run(() => deleteTeam(t.id)) }}>🗑</button>
    </div>
  )
}

function TypeRow({ t, pending, run }: { t: TaskType; pending: boolean; run: (fn: () => Promise<{ ok: boolean; message: string }>) => void }) {
  const [d, setD] = useState(String(t.default_days))
  return (
    <div className="adm-fields" style={{ alignItems: 'center', marginBottom: 8 }}>
      <span style={{ flex: 1, fontSize: 14 }}>{t.label} <span className="cap" style={{ fontSize: 12 }}>({t.kind === 'paper' ? 'credit paper' : t.kind === 'drawdown' ? 'loan drawdown' : 'side task'})</span></span>
      <input type="number" min={1} max={365} value={d} onChange={e => setD(e.target.value)} style={{ width: 80 }} />
      <span className="cap" style={{ margin: 0 }}>days</span>
      <button className="btn ghost" disabled={pending || d === String(t.default_days)} onClick={() => run(() => setTypeDays(t.key, Number(d)))}>Save</button>
    </div>
  )
}
