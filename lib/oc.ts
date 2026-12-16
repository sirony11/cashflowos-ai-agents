import 'server-only'
import { supabase } from '@/lib/supabase'
import { sendMessage } from '@/lib/telegram'
import { daysBetween, getMember, todayMY, canTouch, type Me, type Task } from '@/lib/team'

// Organisation Committee (OC) date on a task. Setting or removing it tells the
// admins (Edmund) and the officer's team lead on Telegram straight away; the
// 9am job then reminds them daily from 5 days before the OC.
export const OC_REMIND_DAYS = 5

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nice = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })

type Person = { id: number; name: string; telegram_id: string | null; role: string; status: string; team_id: number | null; is_lead: boolean }

// Admins + the lead(s) of this officer's team, active and with Telegram linked.
export async function ocRecipients(assigneeTeamId: number | null): Promise<Person[]> {
  const { data } = await supabase.from('app_users').select('id,name,telegram_id,role,status,team_id,is_lead').eq('status', 'active')
  const all = (data ?? []) as Person[]
  return all.filter(p => p.telegram_id && (p.role === 'admin' || (p.is_lead && assigneeTeamId != null && p.team_id === assigneeTeamId)))
}

export async function setOcDate(me: Me, taskId: number, date: string | null, reason?: string): Promise<{ ok: boolean; message: string }> {
  if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, message: 'Pick a valid OC date.' }
  if (date && date < todayMY()) return { ok: false, message: 'The OC date is in the past.' }
  const { data: t } = await supabase.from('team_tasks').select('*').eq('id', taskId).maybeSingle()
  if (!t) return { ok: false, message: 'Task not found.' }
  const task = t as Task
  const m = await getMember(task.assignee_id)
  if (!m || !canTouch(me, m, task)) return { ok: false, message: "You can't change that task." }
  const old = task.oc_date ?? null
  if (date === null && !old) return { ok: false, message: `${task.client} has no OC date to remove.` }
  if (date === old) return { ok: true, message: `${task.client} is already set for OC on ${nice(date!)}.` }

  const { error } = await supabase.from('team_tasks').update({ oc_date: date }).eq('id', taskId)
  if (error) return { ok: false, message: error.message }
  await supabase.from('task_events').insert({
    task_id: taskId, from_stage: task.stage, to_stage: task.stage, by_user_id: me.id,
    by_name: `${me.name} — ${date ? `OC date ${date}` : `OC date removed${reason ? ` (${reason})` : ''}`}`,
  })

  const head = `<b>${esc(task.client)}</b> · ${esc(m.name)}`
  const text = date === null
    ? `❌ <b>Removed from Organisation Committee</b>\n${head}\nWas: ${nice(old!)}${reason ? `\nReason: ${esc(reason)}` : ''}\nBy ${esc(me.name)}`
    : old
      ? `🔁 <b>OC date changed</b>\n${head}\n${nice(old)} → <b>${nice(date)}</b> (${daysBetween(todayMY(), date)} days)\nBy ${esc(me.name)}`
      : `📌 <b>New for Organisation Committee</b>\n${head}\nOC on <b>${nice(date)}</b> (${daysBetween(todayMY(), date)} days)\nBy ${esc(me.name)}`
  const to = (await ocRecipients(m.team_id)).filter(p => p.id !== me.id)
  await Promise.allSettled(to.map(p => sendMessage(p.telegram_id!, text)))
  const told = to.length ? ` Told ${to.map(p => p.name).join(', ')} on Telegram.` : ''
  return {
    ok: true,
    message: date === null ? `${task.client}: OC date removed.${told}` : `${task.client}: OC date set to ${date}.${told}`,
  }
}
