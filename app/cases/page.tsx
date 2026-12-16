import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { dayName, getMe, getTaskTypes, getTeams, stageLabel, taskTiming, tasksFor, visibleMembers } from '@/lib/team'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Cases · SoarHighOS' }

// The list behind the numbers on Home. Access: Team Head (admin) all · team lead own team · officer own only.
const SHOW = {
  all: 'All tasks', open: 'Open tasks', progress: 'In progress', coming: 'Coming due (7 days)', overdue: 'Overdue', done: 'Completed',
} as const
type Show = keyof typeof SHOW

export default async function Cases({ searchParams }: { searchParams: Promise<{ show?: string; person?: string; team?: string }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const me = await getMe(user)
  const q = await searchParams
  const show: Show = q.show && q.show in SHOW ? (q.show as Show) : 'open'

  let people = await visibleMembers(me)
  if (me.role !== 'admin' && !me.is_lead) people = people.filter(m => m.id === me.id)
  const teams = await getTeams()
  if (q.person) people = people.filter(m => m.id === Number(q.person))
  else if (q.team) people = people.filter(m => q.team === 'none' ? m.team_id == null && m.id !== me.id : m.team_id === Number(q.team))
  const title = q.person ? people[0]?.name : q.team ? teams.find(t => String(t.id) === q.team)?.name ?? 'No team' : null

  const [all, types] = await Promise.all([tasksFor(people.map(m => m.id), { includeDone: show === 'all' || show === 'done' }), getTaskTypes()])
  const rows = all.map(t => ({ t, ...taskTiming(t) })).filter(x =>
    show === 'all' ? true
      : show === 'done' ? !!x.t.done_at
      : !x.t.done_at && (show === 'open' ? true : show === 'overdue' ? x.daysLeft < 0 : show === 'progress' ? x.daysLeft >= 0 : x.daysLeft >= 0 && x.daysLeft <= 7))
    .sort((a, b) => (a.t.done_at ? 1 : 0) - (b.t.done_at ? 1 : 0) || a.daysLeft - b.daysLeft)
  const keep = q.person ? `&person=${q.person}` : q.team ? `&team=${q.team}` : ''

  return (
    <div>
      <p className="cap" style={{ marginBottom: 4 }}><Link href="/">‹ Home</Link></p>
      <h1 className="ph">{SHOW[show]}{title ? ` · ${title}` : ''}</h1>
      <p className="cap">{rows.length} task{rows.length === 1 ? '' : 's'}. Tap one to open it.</p>
      <div className="case-tabs">
        {(Object.keys(SHOW) as Show[]).map(k => <Link key={k} href={`/cases?show=${k}${keep}`} className={k === show ? 'on' : ''}>{SHOW[k]}</Link>)}
      </div>
      {people.length === 0 ? <p className="cap">You don&apos;t have access to these tasks.</p> : rows.length === 0 ? <p className="cap">Nothing here.</p> : null}
      <div className="case-list">
        {rows.map(({ t, daysLeft }) => {
          const late = !t.done_at && daysLeft < 0, soon = !t.done_at && daysLeft >= 0 && daysLeft <= 7
          return (
            <Link key={t.id} href={`/team/${t.assignee_id}${t.done_at ? '?done=1' : ''}`} className={`case ${late ? 'late' : soon ? 'soon' : t.done_at ? 'done' : 'ok'}`}>
              <b>{t.client}</b>
              <span>{types.find(y => y.key === t.type)?.label ?? t.type} · {stageLabel(types, t)}</span>
              <span>{people.find(m => m.id === t.assignee_id)?.name}</span>
              <span className="case-due">{t.done_at ? 'Done' : late ? `${-daysLeft}d overdue` : daysLeft === 0 ? 'Due today' : `${daysLeft}d left`} · {dayName(t.due_date)}</span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
