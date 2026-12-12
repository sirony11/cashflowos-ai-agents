import 'server-only'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { sendMessage } from '@/lib/telegram'
import { getTaskTypes, getTeams, stageLabel, taskTiming, type Member, type Task } from '@/lib/team'

// The morning team alert (runs from the daily cron, 9am Malaysia):
//   • each officer with a linked Telegram ID → their overdue + due-within-2-days tasks
//   • each team lead → their team's overdue list
//   • each Admin (and OWNER_CHAT_ID) → overdue count per team + the overdue list
// Nobody gets a message when they have nothing late or due soon.

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export async function sendTeamDigest(): Promise<{ sent: number; overdue: number }> {
  if (!supabaseConfigured) return { sent: 0, overdue: 0 }
  const [{ data: users }, { data: tasks }, types, teams] = await Promise.all([
    supabase.from('app_users').select('id,name,role,status,photo,telegram_id,team_id,is_lead').neq('status', 'disabled'),
    supabase.from('team_tasks').select('*').is('done_at', null),
    getTaskTypes(),
    getTeams(),
  ])
  const people = (users ?? []) as Member[]
  const open = ((tasks ?? []) as Task[]).map(t => ({ t, ...taskTiming(t) }))
  const name = (id: number) => people.find(p => p.id === id)?.name ?? '?'
  const typeLabel = (k: string) => types.find(x => x.key === k)?.label ?? k
  const line = (x: (typeof open)[number], withName = false) =>
    `• ${withName ? `<b>${esc(name(x.t.assignee_id))}</b> · ` : ''}${esc(x.t.client)} — ${typeLabel(x.t.type)} (${stageLabel(types, x.t)}) ` +
    (x.status === 'overdue' ? `<b>${-x.daysLeft}d overdue</b>` : x.daysLeft === 0 ? '<b>due today</b>' : `due in ${x.daysLeft}d`)

  const overdue = open.filter(x => x.status === 'overdue').sort((a, b) => a.daysLeft - b.daysLeft)
  const sends: Promise<unknown>[] = []
  const sentTo = new Set<string>()
  const send = (chat: string, text: string) => { sentTo.add(chat); sends.push(sendMessage(chat, text)) }

  // ① officers
  for (const p of people) {
    if (!p.telegram_id || p.status !== 'active') continue
    const mine = open.filter(x => x.t.assignee_id === p.id && (x.status === 'overdue' || x.status === 'due_soon'))
      .sort((a, b) => a.daysLeft - b.daysLeft)
    if (mine.length) send(p.telegram_id, `⏰ <b>Your tasks needing attention</b>\n${mine.map(x => line(x)).join('\n')}`)
  }

  // ② team leads
  for (const lead of people.filter(p => p.is_lead && p.team_id && p.telegram_id && p.status === 'active')) {
    const late = overdue.filter(x => people.find(p => p.id === x.t.assignee_id)?.team_id === lead.team_id)
    const team = teams.find(t => t.id === lead.team_id)?.name ?? 'your team'
    if (late.length) send(lead.telegram_id!, `🔴 <b>${esc(team)}: ${late.length} overdue</b>\n${late.slice(0, 20).map(x => line(x, true)).join('\n')}`)
  }

  // ③ admins + owner
  if (overdue.length) {
    const perTeam = teams.map(t => {
      const n = overdue.filter(x => people.find(p => p.id === x.t.assignee_id)?.team_id === t.id).length
      return `${esc(t.name)}: <b>${n}</b>`
    })
    const text = `🔴 <b>Team overdue: ${overdue.length} task${overdue.length === 1 ? '' : 's'}</b>\n` +
      (perTeam.length ? perTeam.join(' · ') + '\n\n' : '') +
      overdue.slice(0, 20).map(x => line(x, true)).join('\n') +
      (overdue.length > 20 ? `\n…and ${overdue.length - 20} more in the Team tab.` : '')
    const admins = new Set([
      ...people.filter(p => p.role === 'admin' && p.status === 'active' && p.telegram_id).map(p => p.telegram_id!),
      ...[process.env.OWNER_CHAT_ID?.trim()].filter(Boolean) as string[],
    ])
    for (const chat of admins) send(chat, text)
  }

  const results = await Promise.allSettled(sends)
  return { sent: results.filter(r => r.status === 'fulfilled').length, overdue: overdue.length }
}
