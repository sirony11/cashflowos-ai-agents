'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { closeShotTabAction, bumpShotsAction, createShotTabAction, deleteShotTabAction, shotsPaidAction } from './actions'
import type { ShotTab } from '@/lib/shots'

type U = { id: number; name: string }
type Res = { ok: boolean; message: string }
type Run = (fn: () => Promise<Res>, then?: () => void) => void
const today = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10)

export function ShotForm({ me, users, pending, run, onClose }: { me: { id: number }; users: U[]; pending: boolean; run: Run; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(today())
  const [ids, setIds] = useState<number[]>([])
  const [q, setQ] = useState('')
  const list = users.filter(u => u.id !== me.id && u.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <form className="adm-panel bl-form" onSubmit={e => { e.preventDefault(); run(() => createShotTabAction({ title, date, userIds: ids }), onClose) }}>
      <h2 className="adm-h2" style={{ margin: 0 }}>New shots 🥃 <small className="cap">· live for 45 min</small></h2>
      <label>What was the session?<input value={title} maxLength={80} required onChange={e => setTitle(e.target.value)} placeholder="e.g. Whisky night, Friday" /></label>
      <label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      <span className="food-label">Who is in? ({ids.length})</span>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Find a colleague…" />
      <div className="bl-chips">
        {list.map(u => { const on = ids.includes(u.id); return <button type="button" key={u.id} className={`bl-chip${on ? ' on' : ''}`} onClick={() => setIds(cur => (cur.includes(u.id) ? cur.filter(i => i !== u.id) : [...cur, u.id]))}>{on ? '✓ ' : ''}{u.name}</button> })}
      </div>
      <p className="cap" style={{ margin: 0 }}>Starts a <b>live session for 45 minutes</b> (you can close it earlier). Everyone sees everyone's tally while it runs, tapping <b>+</b> (shots they owe you) or <b>−</b> (shots you owe them).</p>
      <div className="btnrow">
        <button className="btn" disabled={pending || !ids.length || !title.trim()}>Go live &amp; tell everyone</button>
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
      </div>
    </form>
  )
}

function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  return now
}
const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` }

export function ShotList({ me, tabs, pending, run, openId }: { me: { id: number }; tabs: ShotTab[]; pending: boolean; run: Run; openId: number | null }) {
  const router = useRouter()
  const now = useNow()
  const [open, setOpen] = useState<number | null>(openId)
  const anyLive = tabs.some(t => !t.closed && new Date(t.ends_at).getTime() > now)
  const expired = tabs.some(t => !t.closed && new Date(t.ends_at).getTime() <= now)
  // live: everyone sees everyone else's tally — refresh every 4 seconds while a session is running
  useEffect(() => {
    if (!anyLive) return
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh() }, 4000)
    return () => clearInterval(t)
  }, [anyLive, router])
  useEffect(() => { if (expired) router.refresh() }, [expired, router])
  if (!tabs.length) return null
  return (
    <div className="bl-list" style={{ marginBottom: 14 }}>
      {tabs.map(t => {
        const host = t.created_by === me.id
        const left = new Date(t.ends_at).getTime() - now
        const live = !t.closed && left > 0
        const net = t.people.reduce((s, p) => s + p.shots, 0)
        const settled = t.people.filter(p => p.paid_at).length
        const isOpen = open === t.id || (live && open === null)
        return (
          <article key={t.id} className={`bl-card shots${live ? " live" : ""}`}>
            <button className="bl-sum" onClick={() => setOpen(isOpen ? -1 : t.id)} aria-expanded={isOpen}>
              <span><b>🥃 {t.title}</b><small>{t.tab_date} · host {t.host_name}{live ? <> · <span className="bl-livepill">🔴 LIVE {clock(left)}</span></> : " · closed"}</small></span>
              <span className="bl-amt"><b>{net === 0 ? "Even" : net > 0 ? `${net} shot${net === 1 ? "" : "s"} owed to host` : `Host owes ${-net} shot${net === -1 ? "" : "s"}`}</b>{live ? null : <small>{settled}/{t.people.length} settled</small>}</span>
            </button>
            {isOpen ? (
              <div className="bl-detail">
                {t.people.map(p => {
                  const mine = p.user_id === me.id
                  const can = live && (mine || host)
                  return (
                    <div key={p.id} className={`bl-shotrow${mine ? " me" : ""}`}>
                      <span className="bl-shotname">{p.name}{mine ? " (me)" : ""}</span>
                      <span className="bl-stepper">
                        <button type="button" disabled={pending || !can || p.shots <= -99} onClick={() => run(() => bumpShotsAction(p.id, -1))} aria-label="One less shot">−</button>
                        <b>{p.shots > 0 ? `+${p.shots}` : p.shots}</b>
                        <button type="button" disabled={pending || !can || p.shots >= 99} onClick={() => run(() => bumpShotsAction(p.id, 1))} aria-label="One more shot">+</button>
                      </span>
                      <span className="bl-shotamt">{p.shots === 0 ? "even" : p.shots > 0 ? `owes ${p.shots} 🥃` : `is owed ${-p.shots} 🥃`}</span>
                      {!live ? (
                        <span className="bl-shotact">
                          {p.paid_at ? "✅ Settled" : p.shots === 0 ? "✅ Even" : (mine || host) ? <button className="bl-paid" disabled={pending} onClick={() => run(() => shotsPaidAction(p.id))}>Shots paid 🥃</button> : "⏳ Not settled yet"}
                        </span>
                      ) : null}
                    </div>
                  )
                })}
                {host ? (
                  <div className="btnrow" style={{ marginTop: 10 }}>
                    {live ? <button className="btn" disabled={pending} onClick={() => { if (confirm("Close the live session now? The tally becomes final.")) run(() => closeShotTabAction(t.id)) }}>🏁 Close session</button> : null}
                    <button className="btn ghost" disabled={pending} onClick={() => { if (confirm(`Delete "${t.title}"?`)) run(() => deleteShotTabAction(t.id)) }}>🗑 Delete</button>
                  </div>
                ) : null}
                <p className="cap" style={{ margin: "8px 0 0" }}>{live ? "Live: everyone sees everyone's tally and it updates by itself. + = shots you owe the host, − = shots the host owes you. Closes after 45 minutes" + (host ? " or when you tap Close." : " or when the host closes it.") : "Closed — the tally is final. Tap Shots paid 🥃 once settled."}</p>
              </div>
            ) : null}
          </article>
        )
      })}
    </div>
  )
}
