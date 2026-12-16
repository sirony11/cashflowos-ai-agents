import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import Avatar from '@/app/_components/Avatar'
import { getMe, getTaskTypes, getTeams, stageLabel, taskTiming, tasksFor, teamHeads, visibleMembers } from '@/lib/team'

export const dynamic = 'force-dynamic'

export default async function TeamPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const me = await getMe(user)
  const [teams, members, types] = await Promise.all([getTeams(), visibleMembers(me), getTaskTypes()])
  const tasks = await tasksFor(members.map(m => m.id))
  const heads = await teamHeads()
  const byMember = (id: number) => tasks.filter(t => t.assignee_id === id)
  const overdue = tasks.map(t => ({ t, ...taskTiming(t) })).filter(x => x.status === 'overdue').sort((a, b) => a.daysLeft - b.daysLeft)
  const name = (id: number) => members.find(m => m.id === id)?.name ?? '?'
  const typeLabel = (k: string) => types.find(t => t.key === k)?.label ?? k

  const groups = [
    ...teams.map(t => ({ key: String(t.id), title: t.name, people: members.filter(m => m.team_id === t.id && m.role !== 'admin').sort((a, b) => Number(b.is_lead) - Number(a.is_lead)) })),
    { key: 'none', title: 'No team yet', people: members.filter(m => m.team_id == null && m.role !== 'admin') },
  ].filter(g => g.people.length > 0)

  return (
    <div>
      <h1 className="ph">Team</h1>
      <p className="cap">
        {me.role === 'admin' ? 'All teams.' : me.is_lead ? 'Your team.' : 'Your tasks.'} {tasks.length} open task{tasks.length === 1 ? '' : 's'},{' '}
        <b style={{ color: overdue.length ? 'var(--rust)' : undefined }}>{overdue.length} overdue</b>.
      </p>

      {overdue.length > 0 ? (
        <>
          <h2 className="adm-h2" style={{ marginTop: 0 }}>🔴 Overdue</h2>
          <div style={{ overflowX: 'auto', marginBottom: 24 }}>
            <table className="tbl">
              <thead><tr><th>Officer</th><th>Client</th><th>Task</th><th>Stage</th><th>Late by</th></tr></thead>
              <tbody>
                {overdue.map(({ t, daysLeft }) => (
                  <tr key={t.id}>
                    <td><Link href={`/team/${t.assignee_id}`}>{name(t.assignee_id)}</Link></td>
                    <td>{t.client}</td>
                    <td>{typeLabel(t.type)}</td>
                    <td>{stageLabel(types, t)}</td>
                    <td style={{ color: 'var(--rust)', fontWeight: 600 }}>{-daysLeft} day{daysLeft === -1 ? '' : 's'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      <div className="org-head">
        {heads.map(h => {
          const open = byMember(h.id), seen = members.some(m => m.id === h.id)
          return (
            <Link key={h.id} href={`/team/${h.id}`} className="adm-card org-boss" style={{ textDecoration: 'none' }}>
              <span className="adm-new" style={{ background: 'var(--rust)' }}>Team Head</span>
              <Avatar name={h.name} photo={h.photo} size={72} />
              <span className="adm-name">{h.name}</span>
              <span className="adm-date">{seen ? `${open.length} open` : '🔒 Private · give a task'}</span>
            </Link>
          )
        })}
      </div>
      {groups.length > 0 ? <div className="org-line" aria-hidden /> : null}

      {groups.length === 0 ? (
        <p className="cap">No people yet. {me.role === 'admin' ? 'Add teams and invite officers in the Admin tab.' : ''}</p>
      ) : groups.map(g => (
        <section key={g.key}>
          <h2 className="adm-h2">{g.title}</h2>
          <div className="adm-grid">
            {g.people.map(p => {
              const mine = byMember(p.id)
              const late = mine.filter(t => taskTiming(t).status === 'overdue').length
              const soon = mine.filter(t => taskTiming(t).status === 'due_soon').length
              return (
                <Link key={p.id} href={`/team/${p.id}`} className="adm-card" style={{ textDecoration: 'none' }}>
                  {p.is_lead ? <span className="adm-new" style={{ background: 'var(--clay)' }}>Lead</span> : null}
                  <Avatar name={p.name} photo={p.photo} size={72} />
                  <span className="adm-name">{p.name}</span>
                  <span className="adm-date">{mine.length} open</span>
                  {late ? <span className="tt-pill overdue">{late} overdue</span> : soon ? <span className="tt-pill due_soon">{soon} due soon</span> : <span className="tt-pill on_track">On track</span>}
                </Link>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
