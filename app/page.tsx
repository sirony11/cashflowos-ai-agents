import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import Avatar from '@/app/_components/Avatar'
import { getMe, getTaskTypes, getTeams, taskTiming, tasksFor, teamHeads, visibleMembers, type Member, type Task } from '@/lib/team'
import { myNotes } from '@/lib/notes'
import Dashboard from '@/app/_dash/Dashboard'

// Home = what each role needs first:
//   • Admin  → one row per team (with its lead): open, coming due, overdue — expand to see officers
//   • Lead   → one row per officer in their team
//   • Officer→ straight to their own task list
export const dynamic = 'force-dynamic'

const COMING_DAYS = 7   // "coming due" = due today or in the next 7 days (not yet overdue)

type Counts = { open: number; coming: number; overdue: number }
function count(tasks: Task[]): Counts {
  const c = { open: 0, coming: 0, overdue: 0 }
  for (const t of tasks) {
    const { daysLeft } = taskTiming(t)
    c.open++
    if (daysLeft < 0) c.overdue++
    else if (daysLeft <= COMING_DAYS) c.coming++
  }
  return c
}
const sum = (a: Counts[]) => a.reduce((s, c) => ({ open: s.open + c.open, coming: s.coming + c.coming, overdue: s.overdue + c.overdue }), { open: 0, coming: 0, overdue: 0 })

// Each number is a button to the matching list (/cases). `of` = "&person=1" / "&team=2"; null = this viewer may not open it.
function Nums({ c, of }: { c: Counts; of: string | null }) {
  const cell = (show: string, label: string, n: number, pill?: string) => {
    const v = pill && n ? <span className={`tt-pill ${pill}`}>{n}</span> : n
    return <td className="num" data-label={label}>{of !== null && n ? <Link className="num-link" href={`/cases?show=${show}${of}`}>{v}</Link> : v}</td>
  }
  return <>{cell("open", "Open", c.open)}{cell("coming", "Coming due", c.coming, "due_soon")}{cell("overdue", "Overdue", c.overdue, "overdue")}</>
}

function Tiles({ c }: { c: Counts }) {
  return (
    <div className="home-tiles">
      <Link href="/cases?show=open" className="home-tile"><span>Open tasks</span><b>{c.open}</b></Link>
      <Link href="/cases?show=coming" className="home-tile due_soon"><span>Coming due ({COMING_DAYS} days)</span><b>{c.coming}</b></Link>
      <Link href="/cases?show=overdue" className="home-tile overdue"><span>Overdue</span><b>{c.overdue}</b></Link>
    </div>
  )
}

function Person({ m }: { m: Member }) {
  return (
    <Link href={`/team/${m.id}`} className="home-person">
      <Avatar name={m.name} photo={m.photo} size={28} />
      <span>{m.name}</span>
    </Link>
  )
}

export default async function Home() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const me = await getMe(user)

  const members = await visibleMembers(me)
  const [all, types, notes] = await Promise.all([tasksFor(members.map(m => m.id), { includeDone: true }), getTaskTypes(), myNotes(me.id)])
  const tasks = all.filter(t => !t.done_at)
  const scope = me.role === 'admin' ? 'All teams' : me.is_lead ? 'You and your team' : 'Your tasks'
  const dash = <Dashboard name={me.name} scope={scope} tasks={all} members={members} types={types} notes={notes} myId={me.id} />

  // Everyone but the Team Head (and viewers) can give the Team Head a task; the Team page that used to hold this link is gone.
  const heads = me.role !== 'admin' && me.role !== 'viewer' ? await teamHeads() : []
  const giveHead = heads.length ? (
    <p className="cap" style={{ margin: '16px 0 0' }}>
      📥 {heads.map((h, i) => <span key={h.id}>{i ? ', ' : ''}<Link href={`/team/${h.id}`}>Give {h.name} a task</Link></span>)} <span>(Team Head — you see only what you add)</span>
    </p>
  ) : null

  // Officers (and viewers): just the dashboard of their own tasks.
  if (me.role !== 'admin' && !me.is_lead) return <div>{dash}{giveHead}</div>
  const of = (id: number) => count(tasks.filter(t => t.assignee_id === id))

  // ---- Team lead: their officers ----
  if (me.role !== 'admin') {
    const officers = members.filter(m => m.id !== me.id)
    const rows = officers.map(m => ({ m, c: of(m.id) })).sort((a, b) => b.c.overdue - a.c.overdue || b.c.coming - a.c.coming)
    const mine = of(me.id)
    return (
      <div>
        {dash}
        {giveHead}
        <h2 className="ph" style={{ marginTop: 28 }}>My team</h2>
        <p className="cap">Your officers&apos; tasks. Coming due = due within {COMING_DAYS} days.</p>
        <Tiles c={sum(rows.map(r => r.c))} />
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl home-tbl">
            <thead><tr><th>Officer</th><th className="num">Open</th><th className="num">Coming due</th><th className="num">Overdue</th></tr></thead>
            <tbody>
              {rows.length === 0 ? <tr><td colSpan={4} className="cap">No officers in your team yet.</td></tr> : rows.map(({ m, c }) => (
                <tr key={m.id}><td><Person m={m} /></td><Nums c={c} of={`&person=${m.id}`} /></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="cap" style={{ marginTop: 16 }}>
          Your own tasks: {mine.open} open, {mine.coming} coming due, {mine.overdue} overdue — <Link href={`/team/${me.id}`}>open my tasks</Link>
        </p>
      </div>
    )
  }

  // ---- Admin: one row per team, by its lead ----
  const teams = await getTeams()
  const groups = [
    ...teams.map(t => ({ id: String(t.id), name: t.name, people: members.filter(m => m.team_id === t.id) })),
    { id: 'none', name: 'No team', people: members.filter(m => m.team_id == null && m.id !== me.id) },
  ].filter(g => g.id !== 'none' || g.people.length)
  const rows = groups.map(g => {
    const leads = g.people.filter(p => p.is_lead)
    const per = g.people.map(p => ({ m: p, c: of(p.id) }))
    return { g, leads, per, c: sum(per.map(x => x.c)) }
  })

  return (
    <div>
      {dash}
      <h2 className="ph" style={{ marginTop: 28 }}>Teams overview</h2>
      <p className="cap">All teams, by team lead. Coming due = due within {COMING_DAYS} days. Officers are listed under each team; tap a name to open their tasks.</p>
      <Tiles c={sum(rows.map(r => r.c))} />
      <div style={{ overflowX: 'auto' }}>
        <table className="tbl home-tbl">
          <thead><tr><th>Team lead</th><th>Team</th><th className="num">Open</th><th className="num">Coming due</th><th className="num">Overdue</th></tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td colSpan={5} className="cap">No teams yet — add them in Admin.</td></tr> : null}
          </tbody>
          {rows.map(({ g, leads, per, c }) => (
            <tbody key={g.id} className="home-group">
              <tr className="home-team">
                <td>{leads.length ? leads.map(l => <Person key={l.id} m={l} />) : <span className="cap">No lead set</span>}</td>
                <td><b>{g.name}</b> <span className="cap">· {g.people.length} people</span></td>
                <Nums c={c} of={`&team=${g.id}`} />
              </tr>
              {per.sort((a, b) => b.c.overdue - a.c.overdue || b.c.coming - a.c.coming).map(({ m, c: pc }) => (
                <tr key={m.id} className="home-officer">
                  <td colSpan={2}><Person m={m} />{m.is_lead ? <span className="cap"> · lead</span> : null}</td>
                  <Nums c={pc} of={`&person=${m.id}`} />
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  )
}
