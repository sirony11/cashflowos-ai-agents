import { notFound, redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import Avatar from '@/app/_components/Avatar'
import {
  STAGES, canAssign, canEdit, canSee, getMe, getMember, getTaskTypes, getTeams, stageLabel, taskEvents, taskTiming, tasksFor, todayMY,
} from '@/lib/team'
import TaskBoard from './TaskBoard'

export const dynamic = 'force-dynamic'

export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const { id } = await params
  const { done } = await searchParams
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const me = await getMe(user)
  const member = await getMember(Number(id))
  if (!member || !canAssign(me, member) && !(member && canSee(me, member))) notFound()
  const full = canSee(me, member)   // false = Team Head viewed by someone else: only what they added themselves

  const [types, teams] = await Promise.all([getTaskTypes(), getTeams()])
  const tasks = (await tasksFor([member.id], { includeDone: done === '1' })).filter(t => full || t.created_by === me.id)
  const events = await taskEvents(tasks.map(t => t.id))
  const team = teams.find(t => t.id === member.team_id)

  const rows = tasks.map(t => {
    const kind = types.find(x => x.key === t.type)?.kind ?? 'side'
    return {
      ...t,
      ...taskTiming(t),
      typeLabel: types.find(x => x.key === t.type)?.label ?? t.type,
      stageLabel: stageLabel(types, t),
      stages: STAGES[kind] ?? STAGES.side,
      kind,
      checklist: t.checklist ?? null,
      history: events.filter(e => e.task_id === t.id).map(e => ({
        at: new Date(e.at).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
        to: stageLabel(types, { type: t.type, stage: e.to_stage }),
        by: e.by_name ?? '',
      })),
    }
  }).sort((a, b) => (a.done_at ? 1 : 0) - (b.done_at ? 1 : 0) || a.daysLeft - b.daysLeft)

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 6 }}>
        <Avatar name={member.name} photo={member.photo} size={52} />
        <div>
          <h1 className="ph">{member.name}</h1>
          <p className="cap" style={{ margin: 0 }}>{member.role === 'admin' ? 'Team Head' : <>{team?.name ?? 'No team'}{member.is_lead ? ' · Team lead' : ''}</>}</p>
        </div>
      </div>
      {!full ? <p className="cap">🔒 {member.name}&apos;s tasks are private. You can give a new task, and see only the ones you added.</p> : null}
      <TaskBoard
        memberId={member.id}
        editable={full ? canEdit(me, member) : true}
        types={types}
        today={todayMY()}
        rows={rows}
        showingDone={done === '1'}
      />
    </div>
  )
}
