import 'server-only'
import { setOcDate } from '@/lib/oc'
import { supabase } from '@/lib/supabase'
import { matchesDue, resolveWindow, weekBounds } from '@/lib/task-filter'
import type { AppUser } from '@/lib/auth'
import {
  STAGES, DRAWDOWN_CHECKLIST, addTask, checklistSummary, setChecklist, addChecklistItem, removeChecklistItem, getMe, getTaskTypes, moveStage, setDue, stageLabel, taskTiming, tasksFor, todayMY, dayName, visibleMembers, teamHeads,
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
      'person: a name, "me", or "all". Returns EXACT counts (count, overdue_count, due_soon_count, by_type) computed by the server — ' +
      'always quote these numbers, never count the list yourself. For date questions use the filters: ' +
      '"due this week" → period this_week; "next 7 days" → due_within_days 7; ' +
      '"due by Friday" → due_by. Past-due tasks are left out of a date window unless include_overdue is true (report overdue_count separately).',
    input_schema: {
      type: 'object' as const,
      properties: {
        person: { type: 'string', description: '"me" (default), "all", or a team member name.' },
        only_overdue: { type: 'boolean', description: 'Only overdue tasks.' },
        period: { type: 'string', enum: ['today', 'this_week', 'next_week', 'this_month'], description: 'Calendar window (weeks are Monday–Sunday). Prefer this for "this week" / "next week".' },
        due_within_days: { type: 'number', description: 'Due from today to today+N days, e.g. 7.' },
        due_from: { type: 'string', description: 'YYYY-MM-DD, inclusive.' },
        due_by: { type: 'string', description: 'YYYY-MM-DD, inclusive.' },
        include_overdue: { type: 'boolean', description: 'With a date window, also include tasks already past due.' },
        type: { type: 'string', description: 'Optional: paper (credit papers only), side (side tasks only), or a type key like annual_review.' },
      },
    },
  },
]

export const TEAM_WRITE_TOOLS = [
  {
    name: 'team_add_task',
    description:
      'Add a task to the team tracker. type: new_proposal | annual_review | memo | account_opening | report | other | drawdown (loan drawdown — due_date REQUIRED: the drawdown date). ' +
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
      `Loan drawdown stages: preparing, done (Drawn down). For drawdown checklist use checklist_item + checklist_state (also works for custom items), add_checklist_item to add a new item, remove_checklist_item to remove a custom one, e.g. "A-017 valuation report received" → valuation/done, "no feasibility study needed for A-017" → feasibility/na. ` +
      `For Organisation Committee use oc_date (set/change) or remove_oc + oc_reason. ` +
      `Use for "A-017 paper submitted to credit", "mark the ABC account opening done", "push A-017 due date to 2026-12-30".`,
    input_schema: {
      type: 'object' as const,
      properties: {
        client: { type: 'string' },
        person: { type: 'string' },
        stage: { type: 'string', description: 'Stage key.' },
        oc_date: { type: 'string', description: 'Organisation Committee date YYYY-MM-DD for this task (presented by Edmund/the team lead). Setting it notifies the admin and team lead; they get daily reminders from 5 days before.' },
        remove_oc: { type: 'boolean', description: 'true = remove the task from its Organisation Committee date (e.g. not ready / not successful for that OC). Notifies the admin and team lead.' },
        oc_reason: { type: 'string', description: 'Optional short reason when removing the OC date.' },
        checklist_item: { type: 'string', description: 'Loan drawdown checklist item to tick/untick: a standard one (' + DRAWDOWN_CHECKLIST.map(c => `${c.key} (${c.label})`).join(', ') + ') or the words of a custom item someone added.' },
        add_checklist_item: { type: 'string', description: 'Add a NEW custom item to this drawdown\'s checklist, e.g. "insurance cover note". Anyone who can edit the task may do this.' },
        remove_checklist_item: { type: 'string', description: 'Remove a custom item that was added earlier (standard items can\'t be removed). Use the item\'s words.' },
        checklist_state: { type: 'string', enum: ['done', 'na', 'pending'], description: 'done = ticked, na = not applicable, pending = undo.' },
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
  // Forgiving match: any case, extra/missing name parts ("Edmund", "Edmund Tay", "Edmund Tay Kim Joo" all find Edmund).
  const toks = (x: string) => x.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean)
  const qt = toks(q)
  const hits = members.filter(m => {
    const nt = toks(m.name)
    return m.name.toLowerCase().includes(q) || (qt.length > 0 && (qt.every(t => nt.includes(t)) || nt.every(t => qt.includes(t))))
  })
  if (hits.length === 0) return `No one called "${person}" that you can see.`
  return hits
}

export async function runTeamTool(name: string, input: any, me: Me | null, readOnly: boolean): Promise<string> {
  try {
    if (!me) return JSON.stringify({ status: 'error', message: 'Your Telegram is not linked to a user. Ask the admin to link it in the Admin tab.' })
    if (readOnly && name !== 'team_tasks') return JSON.stringify({ status: 'refused', message: 'This user is view-only.' })
    const members = await visibleMembers(me)
    const withHeads = [...members, ...(await teamHeads()).filter(h => !members.some(m => m.id === h.id))]
    const types = await getTaskTypes()

    if (name === 'team_tasks') {
      const who = pick(members, me, input?.person)
      if (typeof who === 'string') return JSON.stringify({ status: 'error', message: who })
      const today = todayMY()
      const win = resolveWindow(input ?? {}, today)
      if (win.error) return JSON.stringify({ status: 'error', message: win.error })
      const typeQ = String(input?.type || '').trim()
      const kindOf = (k: string) => types.find(y => y.key === k)?.kind
      const all = (await tasksFor(who.map(m => m.id))).map(t => ({ t, ...taskTiming(t) }))
      const matched = all
        .filter(x => !typeQ || (typeQ === 'paper' || typeQ === 'side' ? kindOf(x.t.type) === typeQ : x.t.type === typeQ))
        .filter(x => matchesDue(x.t.due_date, today, input ?? {}, win))
        .sort((a, b) => a.daysLeft - b.daysLeft)
      const byType: Record<string, number> = {}
      for (const x of matched) { const l = types.find(y => y.key === x.t.type)?.label ?? x.t.type; byType[l] = (byType[l] ?? 0) + 1 }
      const rows = matched
        .slice(0, 40)
        .map(x => ({
          person: who.find(m => m.id === x.t.assignee_id)?.name,
          client: x.t.client,
          type: types.find(y => y.key === x.t.type)?.label,
          stage: stageLabel(types, x.t),
          days_open: x.daysOpen, days_in_stage: x.daysInStage,
          due: x.t.due_date, due_day: dayName(x.t.due_date), status: x.status, days_left: x.daysLeft,
          ...(x.t.oc_date ? { organisation_committee: x.t.oc_date, organisation_committee_day: dayName(x.t.oc_date) } : {}),
          ...(x.t.checklist?.length ? {
            checklist: x.t.checklist.map(c => `${c.label}: ${c.state === 'done' ? 'done' : c.state === 'na' ? 'not applicable' : 'PENDING'}`),
            checklist_outstanding: checklistSummary(x.t.checklist).pending.length,
          } : {}),
        }))
      return JSON.stringify({
        status: 'ok', today, today_day: dayName(today), week_bounds: weekBounds(today),
        people: who.map(m => m.name),
        filter: { from: win.from ?? null, to: win.to ?? null, only_overdue: !!input?.only_overdue, include_overdue: !!input?.include_overdue, type: typeQ || null },
        count: matched.length,
        overdue_count: all.filter(x => x.status === 'overdue').length,
        due_soon_count: all.filter(x => x.status === 'due_soon').length,
        total_open: all.length,
        by_type: byType,
        listed: rows.length, tasks: rows,
      })
    }

    if (name === 'team_add_task') {
      const who = pick(withHeads, me, input?.person)
      if (typeof who === 'string') return JSON.stringify({ status: 'error', message: who })
      if (who.length !== 1) return JSON.stringify({ status: 'ambiguous', candidates: who.map(m => m.name) })
      const r = await addTask(me, { assigneeId: who[0].id, type: String(input?.type || ''), client: String(input?.client || ''), dueDate: input?.due_date, notes: input?.notes })
      return JSON.stringify({ status: r.ok ? 'added' : 'error', message: r.message })
    }

    if (name === 'team_update_task') {
      const scope = input?.person ? pick(withHeads, me, input.person) : withHeads
      if (typeof scope === 'string') return JSON.stringify({ status: 'error', message: scope })
      const q = String(input?.client || '').trim().toLowerCase()
      const hits = (await tasksFor(scope.map(m => m.id))).filter(t => t.client.toLowerCase().includes(q) && (members.some(m => m.id === t.assignee_id) || t.created_by === me.id))
      if (hits.length === 0) return JSON.stringify({ status: 'error', message: `No open task matching "${input?.client}".` })
      if (hits.length > 1) return JSON.stringify({
        status: 'ambiguous',
        candidates: hits.map(t => `${t.client} · ${types.find(y => y.key === t.type)?.label} · ${withHeads.find(m => m.id === t.assignee_id)?.name}`),
      })
      const out: string[] = []
      if (input?.stage) { const r = await moveStage(me, hits[0].id, String(input.stage)); out.push(r.message); if (!r.ok) return JSON.stringify({ status: 'error', message: r.message }) }
      if (input?.remove_oc) { const r = await setOcDate(me, hits[0].id, null, input.oc_reason ? String(input.oc_reason) : undefined); out.push(r.message); if (!r.ok) return JSON.stringify({ status: 'error', message: r.message }) }
      else if (input?.oc_date) { const r = await setOcDate(me, hits[0].id, String(input.oc_date)); out.push(r.message); if (!r.ok) return JSON.stringify({ status: 'error', message: r.message }) }
      const findItem = (q: string) => {
        const list = hits[0].checklist ?? []; const w = q.trim().toLowerCase()
        return list.find(c => c.key === w || c.label.toLowerCase() === w) ?? list.filter(c => c.label.toLowerCase().includes(w) || w.includes(c.label.toLowerCase()))[0]
      }
      if (input?.add_checklist_item) {
        const r = await addChecklistItem(me, hits[0].id, String(input.add_checklist_item))
        out.push(r.message); if (!r.ok) return JSON.stringify({ status: 'error', message: r.message })
      }
      if (input?.remove_checklist_item) {
        const it = findItem(String(input.remove_checklist_item))
        const r = it ? await removeChecklistItem(me, hits[0].id, it.key) : { ok: false, message: `No checklist item like "${input.remove_checklist_item}" on ${hits[0].client}.` }
        out.push(r.message); if (!r.ok) return JSON.stringify({ status: 'error', message: r.message })
      }
      if (input?.checklist_item) {
        const it = findItem(String(input.checklist_item))
        const r = it ? await setChecklist(me, hits[0].id, it.key, String(input.checklist_state || 'done') as any) : { ok: false, message: `No checklist item like "${input.checklist_item}" on ${hits[0].client}.` }
        out.push(r.message); if (!r.ok) return JSON.stringify({ status: 'error', message: r.message })
      }
      if (input?.due_date) { const r = await setDue(me, hits[0].id, String(input.due_date)); out.push(r.message); if (!r.ok) return JSON.stringify({ status: 'error', message: r.message }) }
      return JSON.stringify({ status: out.length ? 'updated' : 'noop', message: out.join(' ') || 'Nothing to change — give a stage, due date, OC date or checklist item.' })
    }
    return JSON.stringify({ status: 'error', message: 'Unknown team tool.' })
  } catch (e: any) {
    return JSON.stringify({ status: 'error', message: e?.message || 'Team tool failed.' })
  }
}
