import 'server-only'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import type { AppUser } from '@/lib/auth'
import { sendMessage } from '@/lib/telegram'

// Team task tracker: who can see/edit whom, task stages, time-in-stage, overdue.
// Used by the web app (Team pages) AND the Telegram bot, so the rules are identical.

export type Team = { id: number; name: string; sort: number }
export type Kind = 'paper' | 'side' | 'drawdown'
export type TaskType = { key: string; label: string; kind: Kind; default_days: number; sort: number }
export type CheckState = 'pending' | 'done' | 'na'
export type CheckItem = { key: string; label: string; state: CheckState }
export type Member = Pick<AppUser, 'id' | 'name' | 'role' | 'status' | 'photo' | 'telegram_id'> & { team_id: number | null; is_lead: boolean }
export type Task = {
  id: number; assignee_id: number; type: string; client: string; notes: string | null
  stage: string; stage_started_at: string; start_date: string; due_date: string
  done_at: string | null; created_at: string
  checklist?: CheckItem[] | null
  created_by?: number | null
  oc_date?: string | null
}
export type Me = AppUser & { team_id?: number | null; is_lead?: boolean }

// Loan drawdown checklist — every new drawdown starts with these, each pending.
export const DRAWDOWN_CHECKLIST: { key: string; label: string }[] = [
  { key: 'solicitor', label: 'Solicitor appointed' },
  { key: 'valuation', label: 'Valuation report' },
  { key: 'feasibility', label: 'Feasibility study' },
  { key: 'account_opening', label: 'Account opening' },
]

export const STAGES: Record<Kind, { key: string; label: string }[]> = {
  paper: [
    { key: 'gathering', label: 'Info gathering' },
    { key: 'drafting', label: 'Drafting' },
    { key: 'lead_review', label: 'Team lead review' },
    { key: 'submitted', label: 'Submitted to Credit' },
    { key: 'queries', label: 'Credit queries' },
    { key: 'done', label: 'Approved / Done' },
  ],
  drawdown: [
    { key: 'preparing', label: 'Preparing' },
    { key: 'done', label: 'Drawn down' },
  ],
  side: [
    { key: 'todo', label: 'To do' },
    { key: 'in_progress', label: 'In progress' },
    { key: 'done', label: 'Done' },
  ],
}

// ---- dates (Malaysia time) ----------------------------------------------------
export const todayMY = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10)
export const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10)
}
export const dayName = (iso: string) => new Date(iso.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const daysBetween = (fromIso: string, toIso: string) =>
  Math.round((new Date(toIso.slice(0, 10) + 'T00:00:00Z').getTime() - new Date(fromIso.slice(0, 10) + 'T00:00:00Z').getTime()) / 864e5)
const myDate = (ts: string) => new Date(new Date(ts).getTime() + 8 * 36e5).toISOString().slice(0, 10)

export function taskTiming(t: Task) {
  const today = todayMY()
  const end = t.done_at ? myDate(t.done_at) : today
  const daysOpen = Math.max(0, daysBetween(t.start_date, end))
  const daysInStage = Math.max(0, daysBetween(myDate(t.stage_started_at), end))
  const daysLeft = daysBetween(today, t.due_date)
  const status: 'done' | 'overdue' | 'due_soon' | 'on_track' =
    t.done_at ? 'done' : daysLeft < 0 ? 'overdue' : daysLeft <= 2 ? 'due_soon' : 'on_track'
  return { daysOpen, daysInStage, daysLeft, status }
}

export function stageLabel(types: TaskType[], t: Pick<Task, 'type' | 'stage'>) {
  const kind = types.find(x => x.key === t.type)?.kind ?? 'side'
  return (STAGES[kind] ?? STAGES.side).find(s => s.key === t.stage)?.label ?? t.stage
}

// ---- access rules -------------------------------------------------------------
// Admin: everyone. Team lead: their own team + admins. Officer: themselves + their team lead + admins. Viewer: edit nothing.
export function canSee(me: Me, m: Member) {
  if (me.role === 'admin' || me.id === m.id) return true
  if (m.role === 'admin') return false                      // the Team Head's tasks are private (admins only)
  if (me.team_id != null && m.is_lead && m.team_id === me.team_id) return true   // ...and their own team lead
  return !!me.is_lead && me.team_id != null && me.team_id === m.team_id
}
export function canEdit(me: Me, m: Member) {
  if (me.role === 'viewer') return false
  return canSee(me, m)
}

// Anyone (not a viewer) may GIVE the Team Head (admin) a task; they can then see/edit only the ones they added.
export function canAssign(me: Me, m: Member) {
  return me.role !== 'viewer' && (canSee(me, m) || m.role === 'admin')
}
export function canTouch(me: Me, m: Member, t: { created_by?: number | null }) {
  return canEdit(me, m) || (me.role !== 'viewer' && m.role === 'admin' && t.created_by === me.id)
}
export async function teamHeads(): Promise<Member[]> {
  const { data } = await supabase.from('app_users').select(MEMBER_COLS).eq('role', 'admin').neq('status', 'disabled').order('name')
  return (data ?? []) as Member[]
}

// Client must be a code/nickname: refuse anything that looks like an account/IC number.
export function clientProblem(client: string): string | null {
  const c = client.trim()
  if (!c) return 'Enter a client code or nickname.'
  if (c.length > 40) return 'Keep the client code short (40 characters max).'
  if (/\d{7,}/.test(c.replace(/[\s-]/g, ''))) return 'That looks like an account or IC number. Use a client code instead.'
  return null
}

// ---- reads ----------------------------------------------------------------------
const MEMBER_COLS = 'id,name,role,status,photo,telegram_id,team_id,is_lead'

export async function getTeams(): Promise<Team[]> {
  if (!supabaseConfigured) return []
  const { data } = await supabase.from('teams').select('id,name,sort').order('sort').order('name')
  return (data ?? []) as Team[]
}

export async function getTaskTypes(): Promise<TaskType[]> {
  if (!supabaseConfigured) return []
  const { data } = await supabase.from('task_types').select('*').order('sort')
  return (data ?? []) as TaskType[]
}

export async function getMe(user: AppUser): Promise<Me> {
  const { data } = await supabase.from('app_users').select('team_id,is_lead').eq('id', user.id).maybeSingle()
  return { ...user, team_id: data?.team_id ?? null, is_lead: !!data?.is_lead }
}

export async function getMember(id: number): Promise<Member | null> {
  const { data } = await supabase.from('app_users').select(MEMBER_COLS).eq('id', id).maybeSingle()
  return (data as Member) ?? null
}

// Everyone `me` may see (not disabled), sorted by name.
export async function visibleMembers(me: Me): Promise<Member[]> {
  if (!supabaseConfigured) return []
  const { data } = await supabase.from('app_users').select(MEMBER_COLS).neq('status', 'disabled').order('name')
  return ((data ?? []) as Member[]).filter(m => canSee(me, m))
}

export async function tasksFor(memberIds: number[], opts: { includeDone?: boolean } = {}): Promise<Task[]> {
  if (!supabaseConfigured || memberIds.length === 0) return []
  let q = supabase.from('team_tasks').select('*').in('assignee_id', memberIds).order('due_date')
  if (!opts.includeDone) q = q.is('done_at', null)
  const { data } = await q
  return (data ?? []) as Task[]
}

export async function openOverdueCounts(memberIds: number[]): Promise<Record<number, { open: number; overdue: number }>> {
  const out: Record<number, { open: number; overdue: number }> = {}
  const today = todayMY()
  for (const t of await tasksFor(memberIds)) {
    const c = (out[t.assignee_id] ??= { open: 0, overdue: 0 })
    c.open++
    if (t.due_date < today) c.overdue++
  }
  return out
}

export async function taskEvents(taskIds: number[]) {
  if (taskIds.length === 0) return []
  const { data } = await supabase.from('task_events').select('*').in('task_id', taskIds).order('at')
  return (data ?? []) as { id: number; task_id: number; from_stage: string | null; to_stage: string; by_name: string | null; at: string }[]
}

// ---- writes (every one re-checks access) ---------------------------------------
type R = { ok: boolean; message: string; task?: Task }

export async function addTask(me: Me, input: { assigneeId: number; type: string; client: string; dueDate?: string; notes?: string }): Promise<R> {
  const m = await getMember(input.assigneeId)
  if (!m || !canAssign(me, m)) return { ok: false, message: "You can't add tasks for that person." }
  const tt = (await getTaskTypes()).find(t => t.key === input.type)
  if (!tt) return { ok: false, message: 'Unknown task type.' }
  const problem = clientProblem(input.client)
  if (problem) return { ok: false, message: problem }
  const today = todayMY()
  const validDue = !!input.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)
  if (tt.kind === 'drawdown' && !validDue) return { ok: false, message: 'Enter the drawdown due date.' }
  const due = validDue ? input.dueDate! : addDays(today, tt.default_days)
  const stage = STAGES[tt.kind][0].key
  const { data, error } = await supabase.from('team_tasks').insert({
    assignee_id: m.id, type: tt.key, client: input.client.trim(), notes: input.notes?.trim() || null,
    stage, start_date: today, due_date: due, created_by: me.id,
    checklist: tt.kind === 'drawdown' ? DRAWDOWN_CHECKLIST.map(c => ({ ...c, state: 'pending' })) : null,
  }).select('*').single()
  if (error) return { ok: false, message: error.message }
  await supabase.from('task_events').insert({ task_id: data.id, from_stage: null, to_stage: stage, by_user_id: me.id, by_name: me.name })
  // Tell the officer on Telegram when someone else (lead/admin) gives them a task.
  let told = ''
  if (m.id !== me.id && m.telegram_id && m.status === 'active') {
    await sendMessage(m.telegram_id, newTaskText(me.name, tt, data as Task)).catch(() => {})
    told = ` ${m.name} was told on Telegram.`
  }
  return { ok: true, message: `Added ${tt.label} for ${input.client.trim()} (${m.name}), due ${dayName(due)}.${told}`, task: data as Task }
}

const nice = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })

// A due date moved → tell the admins, the officer's team lead and the officer (not the person who made the change).
async function notifyDueMoved(me: Me, m: Member, task: Task, from: string, to: string): Promise<string> {
  const { data } = await supabase.from('app_users').select('id,name,role,status,telegram_id,team_id,is_lead').eq('status', 'active')
  const all = (data ?? []) as { id: number; name: string; role: string; telegram_id: string | null; team_id: number | null; is_lead: boolean }[]
  const to_ = all.filter(p => p.telegram_id && p.id !== me.id &&
    (p.role === 'admin' || p.id === m.id || (p.is_lead && m.team_id != null && p.team_id === m.team_id)))
  const d = daysBetween(from, to)
  const text = [`📅 <b>Due date moved</b>`, `<b>${escH(task.client)}</b> · ${escH(m.name)}`,
    `${nice(from)} → <b>${nice(to)}</b> (${d > 0 ? '+' : ''}${d} day${Math.abs(d) === 1 ? '' : 's'}, ${d > 0 ? 'pushed back' : 'brought forward'})`,
    `By ${escH(me.name)}`, `Open: https://soarhighos.vercel.app/team/${m.id}`].join('\n')
  await Promise.allSettled(to_.map(p => sendMessage(p.telegram_id!, text)))
  return to_.length ? ` Told ${to_.map(p => p.name).join(', ')} on Telegram.` : ''
}

async function loadEditable(me: Me, taskId: number) {
  const { data: t } = await supabase.from('team_tasks').select('*').eq('id', taskId).maybeSingle()
  if (!t) return { error: 'Task not found.' as const }
  const m = await getMember(t.assignee_id)
  if (!m || !canTouch(me, m, t as Task)) return { error: "You can't change that task." as const }
  return { task: t as Task, member: m }
}

export async function moveStage(me: Me, taskId: number, toStage: string): Promise<R> {
  const r = await loadEditable(me, taskId)
  if ('error' in r) return { ok: false, message: r.error! }
  const types = await getTaskTypes()
  const kind = types.find(x => x.key === r.task.type)?.kind ?? 'side'
  if (!(STAGES[kind] ?? STAGES.side).some(s => s.key === toStage)) return { ok: false, message: 'Unknown stage for this task.' }
  if (toStage === r.task.stage) return { ok: true, message: 'Already at that stage.', task: r.task }
  const now = new Date().toISOString()
  const { data, error } = await supabase.from('team_tasks')
    .update({ stage: toStage, stage_started_at: now, done_at: toStage === 'done' ? now : null })
    .eq('id', taskId).select('*').single()
  if (error) return { ok: false, message: error.message }
  await supabase.from('task_events').insert({ task_id: taskId, from_stage: r.task.stage, to_stage: toStage, by_user_id: me.id, by_name: me.name })
  return { ok: true, message: `${r.task.client}: moved to ${stageLabel(types, { type: r.task.type, stage: toStage })}.`, task: data as Task }
}

export async function setDue(me: Me, taskId: number, dueDate: string): Promise<R> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return { ok: false, message: 'Pick a valid date.' }
  const r = await loadEditable(me, taskId)
  if ('error' in r) return { ok: false, message: r.error! }
  if (dueDate === r.task.due_date) return { ok: true, message: `${r.task.client}: due date is already ${dueDate}.` }
  const { error } = await supabase.from('team_tasks').update({ due_date: dueDate }).eq('id', taskId)
  if (error) return { ok: false, message: error.message }
  await supabase.from('task_events').insert({ task_id: taskId, from_stage: r.task.stage, to_stage: r.task.stage, by_user_id: me.id, by_name: `${me.name} — due ${r.task.due_date} → ${dueDate}` })
  const told = await notifyDueMoved(me, r.member, r.task, r.task.due_date, dueDate)
  return { ok: true, message: `${r.task.client}: due date now ${dayName(dueDate)}.${told}` }
}

// Edit the client code / notes (and due date, which notifies) of a task.
export async function editTask(me: Me, taskId: number, input: { client?: string; notes?: string; dueDate?: string }): Promise<R> {
  const r = await loadEditable(me, taskId)
  if ('error' in r) return { ok: false, message: r.error! }
  const patch: Record<string, string | null> = {}
  if (input.client !== undefined && input.client.trim() !== r.task.client) {
    const problem = clientProblem(input.client); if (problem) return { ok: false, message: problem }
    patch.client = input.client.trim()
  }
  if (input.notes !== undefined && (input.notes.trim() || null) !== (r.task.notes ?? null)) patch.notes = input.notes.trim() || null
  const dueMoved = !!input.dueDate && input.dueDate !== r.task.due_date
  if (dueMoved && !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate!)) return { ok: false, message: 'Pick a valid date.' }
  if (!Object.keys(patch).length && !dueMoved) return { ok: true, message: 'Nothing changed.' }
  if (Object.keys(patch).length) {
    const { error } = await supabase.from('team_tasks').update(patch).eq('id', taskId)
    if (error) return { ok: false, message: error.message }
  }
  let msg = `${patch.client ?? r.task.client}: updated.`
  if (dueMoved) { const d = await setDue(me, taskId, input.dueDate!); if (!d.ok) return d; msg += ` ${d.message.replace(/^[^:]*: /, '')}` }
  return { ok: true, message: msg }
}

export async function deleteTask(me: Me, taskId: number): Promise<R> {
  const r = await loadEditable(me, taskId)
  if ('error' in r) return { ok: false, message: r.error! }
  const { error } = await supabase.from('team_tasks').delete().eq('id', taskId)
  if (error) return { ok: false, message: error.message }
  return { ok: true, message: `${r.task.client} task deleted.` }
}

export async function setChecklist(me: Me, taskId: number, key: string, state: CheckState): Promise<R> {
  if (!['pending', 'done', 'na'].includes(state)) return { ok: false, message: 'State must be done, na or pending.' }
  const r = await loadEditable(me, taskId)
  if ('error' in r) return { ok: false, message: r.error! }
  const list = (r.task.checklist ?? []) as CheckItem[]
  const item = list.find(c => c.key === key)
  if (!item) return { ok: false, message: 'That checklist item is not on this task.' }
  const next = list.map(c => (c.key === key ? { ...c, state } : c))
  const { error } = await supabase.from('team_tasks').update({ checklist: next }).eq('id', taskId)
  if (error) return { ok: false, message: error.message }
  const word = state === 'done' ? 'ticked' : state === 'na' ? 'marked Not applicable' : 'reset to pending'
  return { ok: true, message: `${r.task.client}: ${item.label} ${word}.` }
}

// Anyone who can edit the task may add their own checklist items (keys start with "x_") and remove them again.
export async function addChecklistItem(me: Me, taskId: number, label: string): Promise<R> {
  const l = label.trim().replace(/\s+/g, " ")
  if (!l || l.length > 80) return { ok: false, message: "Give the item a short name (up to 80 characters)." }
  const r = await loadEditable(me, taskId)
  if ("error" in r) return { ok: false, message: r.error! }
  const list = (r.task.checklist ?? []) as CheckItem[]
  if (!list.length && !r.task.checklist) return { ok: false, message: "Only loan drawdowns have a checklist." }
  if (list.length >= 30) return { ok: false, message: "That checklist is full (30 items)." }
  if (list.some(c => c.label.toLowerCase() === l.toLowerCase())) return { ok: false, message: "That item is already on the list." }
  const next = [...list, { key: "x_" + Date.now().toString(36), label: l, state: "pending" as const }]
  const { error } = await supabase.from("team_tasks").update({ checklist: next }).eq("id", taskId)
  if (error) return { ok: false, message: error.message }
  return { ok: true, message: `${r.task.client}: added "${l}" to the checklist.` }
}
export async function removeChecklistItem(me: Me, taskId: number, key: string): Promise<R> {
  const r = await loadEditable(me, taskId)
  if ("error" in r) return { ok: false, message: r.error! }
  const list = (r.task.checklist ?? []) as CheckItem[]
  const item = list.find(c => c.key === key)
  if (!item || !key.startsWith("x_")) return { ok: false, message: "Only items you added can be removed." }
  const { error } = await supabase.from("team_tasks").update({ checklist: list.filter(c => c.key !== key) }).eq("id", taskId)
  if (error) return { ok: false, message: error.message }
  return { ok: true, message: `${r.task.client}: removed "${item.label}".` }
}

export function checklistSummary(list: CheckItem[] | null | undefined) {
  const items = list ?? []
  const pending = items.filter(c => c.state === 'pending')
  return { total: items.length, done: items.filter(c => c.state === 'done').length, na: items.filter(c => c.state === 'na').length, pending }
}

const escH = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export function newTaskText(byName: string, tt: TaskType, t: Pick<Task, 'id' | 'client' | 'notes' | 'due_date' | 'assignee_id'>) {
  const days = daysBetween(todayMY(), t.due_date)
  const when = new Date(t.due_date + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
  return [
    `📥 <b>New task from ${escH(byName)}</b>`,
    `<b>${escH(t.client)}</b> — ${escH(tt.label)}`,
    `${tt.kind === 'drawdown' ? 'Drawdown' : 'Due'} <b>${when}</b> (${days} day${days === 1 ? '' : 's'})`,
    ...(t.notes ? [`📝 ${escH(t.notes)}`] : []),
    ...(tt.kind === 'drawdown' ? ['Checklist: solicitor, valuation, feasibility, account opening.'] : []),
    `Open: https://soarhighos.vercel.app/team/${t.assignee_id}`,
  ].join('\n')
}
