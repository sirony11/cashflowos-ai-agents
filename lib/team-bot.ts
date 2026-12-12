import 'server-only'
import { supabase } from '@/lib/supabase'
import type { AppUser } from '@/lib/auth'
import {
  STAGES, addTask, getMe, getTaskTypes, moveStage, setDue, stageLabel, taskTiming, tasksFor, todayMY, visibleMembers,
  type Me, type Member,
} from '@/lib/team'

// Telegram tools for the team tracker. Same access rules as the app (lib/team.ts):
// officers see/update their own tasks, leads their team, admins everyone, viewers read only.

const paperStages = STAGES.paper.map(s => `${s.key} (${s.label})`).join(', ')
const sideStages = STAGES.side.map(s => `${s.key} (${s.label})`).join(', ')

export const TEAM_READ_TOOLS = [
  {
    name: 'team_tasks',
    description:
      'List team task-tracker tasks (credit papers: new proposal / annual review / memo; side tasks: account opening, reports). ' +
      'Use for "what are my tasks", "what is overdue", "how is Aisyah doing", "status of A-017". ' +
      'person: a name, "me", or "all". Returns client code, type, stage, days open, days in stage, due date, status.',
    input_schema: {
      type: 'object' as const,
      properties: {
        person: { type: 'string', description: '"me" (default), "all", or a team member name.' },
        only_overdue: { type: 'boolean', description: 'Only overdue tasks.' },
      },
    },
  },
]

export const TEAM_WRITE_TOOLS = [
  {
    name: 'team_add_task',
    description:
      'Add a task to the team tracker. type: new_proposal | annual_review | memo | account_opening | report | other. ' +
      'client must be a client CODE or nickname (never a full legal name, IC or account number). ' +
      'due_date optional YYYY-MM-DD (default comes from the task type). person: "me" or a member name.',
    input_schema: {
      type: 'object' as const,
      properties: {
        person: { type: 'string' },
        type: { type: 'string' },
        client: { type: 'string' },
        due_date: { type: 'string' },
        notes: { type: 'string' },
      },
      required: ['type', 'client'],
    },
  },
  {
    name: 'team_update_task',
    description:
      `Move a team task to a stage and/or change its due date. Find it by client code (and person if ambiguous). ` +
      `Credit paper stages: ${paperStages}. Side task stages: ${sideStages}. ` +
      `Use for "A-017 paper submitted to credit", "mark the ABC account opening done", "push A-017 due date to 2026-12-30".`,
    input_schema: {
      type: 'object' as const,
      properties: {
        client: { type: 'string' },
        person: { type: 'string' },
        stage: { type: 'string', description: 'Stage key.' },
        due_date: { type: 'string', description: 'YYYY-MM-DD' },
      },
      required: ['client'],
    },
  },
]

export const TEAM_TOOL_NAMES = new Set([...TEAM_READ_TOOLS, ...TEAM_WRITE_TOOLS].map(t => t.name))

// Who the Telegram sender is in the app. Env-listed owner with no linked user → first active Admin.
export async function botMe(user: AppUser | null): Promise<Me | null> {
  if (user) return getMe(user)
  const { data } = await supabase.from('app_users').select('id,email,name,role,status,telegram_id,photo,created_at,last_login_at')
    .eq('role', 'admin').eq('status', 'active').order('id').limit(1).maybeSingle()
  return data ? getMe(data as AppUser) : null
}

function pick(members: Member[], me: Me, person?: string): Member[] | string {
  const q = (person || 'me').trim().toLowerCase()
  if (q === 'me' || q === 'my' || q === 'mine') return members.filter(m => m.id === me.id)
  if (q === 'all' || q === 'team' || q === 'everyone') return members
  const hits = members.filter(m => m.name.toLowerCase().includes(q))
  if (hits.length === 0) return `No one called "${person}" that you can see.`
  return hits
}

export async function runTeamTool(name: string, input: any, me: Me | null, readOnly: boolean): Promise<string> {
  try {
    if (!me) return JSON.stringify({ status: 'error', message: 'Your Telegram is not linked to a user. Ask the admin to link it in the Admin tab.' })
    if (readOnly && name !== 'team_tasks') return JSON.stringify({ status: 'refused', message: 'This user is view-only.' })
    const members = await visibleMembers(me)
    const types = await getTaskTypes()

    if (name === 'team_tasks') {
      const who = pick(members, me, input?.person)
      if (typeof who === 'string') return JSON.stringify({ status: 'error', message: who })
      const tasks = await tasksFor(who.map(m => m.id))
      const rows = tasks.map(t => ({ t, ...taskTiming(t) }))
        .filter(x => !input?.only_overdue || x.status === 'overdue')
        .sort((a, b) => a.daysLeft - b.daysLeft)
        .slice(0, 40)
        .map(x => ({
          person: who.find(m => m.id === x.t.assignee_id)?.name,
          client: x.t.client,
          type: types.find(y => y.key === x.t.type)?.label,
          stage: stageLabel(types, x.t),
          days_open: x.daysOpen, days_in_stage: x.daysInStage,
          due: x.t.due_date, status: x.status, days_left: x.daysLeft,
        }))
      return JSON.stringify({ status: 'ok', today: todayMY(), count: rows.length, tasks: rows })
    }

    if (name === 'team_add_task') {
      const who = pick(members, me, input?.person)
      if (typeof who === 'string') return JSON.stringify({ status: 'error', message: who })
      if (who.length !== 1) return JSON.stringify({ status: 'ambiguous', candidates: who.map(m => m.name) })
      const r = await addTask(me, { assigneeId: who[0].id, type: String(input?.type || ''), client: String(input?.client || ''), dueDate: input?.due_date, notes: input?.notes })
      return JSON.stringify({ status: r.ok ? 'added' : 'error', message: r.message })
    }

    if (name === 'team_update_task') {
      const scope = input?.person ? pick(members, me, input.person) : members
      if (typeof scope === 'string') return JSON.stringify({ status: 'error', message: scope })
      const q = String(input?.client || '').trim().toLowerCase()
      const hits = (await tasksFor(scope.map(m => m.id))).filter(t => t.client.toLowerCase().includes(q))
      if (hits.length === 0) return JSON.stringify({ status: 'error', message: `No open task matching "${input?.client}".` })
      if (hits.length > 1) return JSON.stringify({
        status: 'ambiguous',
        candidates: hits.map(t => `${t.client} · ${types.find(y => y.key === t.type)?.label} · ${members.find(m => m.id === t.assignee_id)?.name}`),
      })
      const out: string[] = []
      if (input?.stage) { const r = await moveStage(me, hits[0].id, String(input.stage)); out.push(r.message); if (!r.ok) return JSON.stringify({ status: 'error', message: r.message }) }
      if (input?.due_date) { const r = await setDue(me, hits[0].id, String(input.due_date)); out.push(r.message); if (!r.ok) return JSON.stringify({ status: 'error', message: r.message }) }
      return JSON.stringify({ status: out.length ? 'updated' : 'noop', message: out.join(' ') || 'Nothing to change — give a stage or due date.' })
    }
    return JSON.stringify({ status: 'error', message: 'Unknown team tool.' })
  } catch (e: any) {
    return JSON.stringify({ status: 'error', message: e?.message || 'Team tool failed.' })
  }
}
