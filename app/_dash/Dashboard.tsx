import Link from 'next/link'
import { STAGES, taskTiming, todayMY, type Member, type Task, type TaskType } from '@/lib/team'
import type { Note } from '@/lib/notes'
import TaskCalendar, { type CalItem } from './TaskCalendar'
import StickyNotes from './StickyNotes'

// Home dashboard: totals, stage %, due-date calendar, private sticky notes.
// `tasks` must include done ones (for Completed + the stage chart).
const RING = ['#7C6FE0', '#4FA3A5', '#E58C7A', '#E0B04F', '#6C9BD2', '#B07CC6', '#8AA36B', '#D97757']

export default function Dashboard({ name, scope, tasks, members, types, notes, myId }: {
  name: string; scope: string; tasks: Task[]; members: Member[]; types: TaskType[]; notes: Note[]; myId: number
}) {
  const today = todayMY()
  const open = tasks.filter(t => !t.done_at)
  const overdue = open.filter(t => taskTiming(t).daysLeft < 0).length
  const done = tasks.length - open.length

  // Stage share: every open task by its stage, plus Completed.
  const kindOf = (t: Task) => types.find(x => x.key === t.type)?.kind ?? 'side'
  const order: string[] = []
  for (const k of ['paper', 'side', 'drawdown'] as const) for (const s of STAGES[k]) if (s.key !== 'done' && !order.includes(s.label)) order.push(s.label)
  const counts: Record<string, number> = {}
  for (const t of open) {
    const lab = STAGES[kindOf(t)].find(s => s.key === t.stage)?.label ?? t.stage
    counts[lab] = (counts[lab] ?? 0) + 1
  }
  const slices = [...order.filter(l => counts[l]).map(l => ({ label: l, n: counts[l] })), ...(done ? [{ label: 'Completed', n: done }] : [])]
  const total = tasks.length
  let acc = 0
  const grad = slices.map((s, i) => {
    const a = acc / total * 100; acc += s.n; const b = acc / total * 100
    return `${s.label === 'Completed' ? '#5BB98B' : RING[i % RING.length]} ${a}% ${b}%`
  }).join(', ')

  const who = (id: number) => members.find(m => m.id === id)?.name ?? ''
  const typeLabel = (k: string) => types.find(x => x.key === k)?.label ?? k
  const cal: CalItem[] = open.map(t => ({
    id: t.id, date: t.due_date, client: t.client, who: who(t.assignee_id), whoId: t.assignee_id,
    type: typeLabel(t.type), overdue: taskTiming(t).daysLeft < 0,
  }))
  const pct = (n: number) => total ? Math.round(n / total * 100) : 0

  return (
    <div className="dash">
      <div className="dash-main">
        <div className="dash-welcome">
          <div>
            <p className="cap" style={{ margin: 0 }}>{new Date(today + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>
            <h1>Hi {name.split(' ')[0]} 👋</h1>
            <p className="cap" style={{ margin: 0 }}>{scope}</p>
          </div>
          <Link href={`/team/${myId}`} className="dash-btn">Open my tasks</Link>
        </div>

        <div className="dash-tiles">
          <Link href="/cases?show=all" className="dash-tile t-total"><span>📋</span><b>{total}</b><small>Total tasks</small></Link>
          <Link href="/cases?show=progress" className="dash-tile t-prog"><span>⏳</span><b>{open.length - overdue}</b><small>In progress</small></Link>
          <Link href="/cases?show=overdue" className="dash-tile t-late"><span>⏰</span><b>{overdue}</b><small>Overdue</small></Link>
          <Link href="/cases?show=done" className="dash-tile t-done"><span>✅</span><b>{done}</b><small>Completed</small></Link>
        </div>

        <div className="dash-row">
          <section className="dash-card">
            <div className="dash-head"><h2>Task percentage by stage</h2></div>
            {total === 0 ? <p className="cap">No tasks yet.</p> : (
              <div className="donut-wrap">
                <div className="donut" style={{ background: `conic-gradient(${grad})` }}>
                  <div><b>{pct(done)}%</b><small>completed</small></div>
                </div>
                <ul className="donut-legend">
                  {slices.map((s, i) => (
                    <li key={s.label}>
                      <i style={{ background: s.label === 'Completed' ? '#5BB98B' : RING[i % RING.length] }} />
                      <span>{s.label}</span><b>{s.n}</b><em>{pct(s.n)}%</em>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
          <TaskCalendar items={cal} today={today} showWho={members.length > 1} />
        </div>
      </div>
      <aside className="dash-side"><StickyNotes initial={notes} /></aside>
    </div>
  )
}
