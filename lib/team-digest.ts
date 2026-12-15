import 'server-only'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { sendMessage } from '@/lib/telegram'
import { OC_REMIND_DAYS } from '@/lib/oc'
import { checklistSummary, daysBetween, dayName, getTaskTypes, getTeams, stageLabel, taskTiming, todayMY, type Member, type Task } from '@/lib/team'

// The morning team alert (runs from the daily cron, 9am Malaysia):
//   • each officer with a linked Telegram ID → their overdue + due-within-2-days tasks
//   • each team lead → their team's overdue list
//   • each Admin (and OWNER_CHAT_ID) → overdue count per team + the overdue list
// Nobody gets a message when they have nothing late or due soon.

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// dryRun: build every message but send nothing — returns them for checking.
export async function sendTeamDigest(opts: { dryRun?: boolean; today?: string } = {}): Promise<{ sent: number; overdue: number; preview?: { to: string; text: string }[] }> {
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
  const preview: { to: string; text: string }[] = []
  const send = (chat: string, text: string) => {
    sentTo.add(chat)
    if (opts.dryRun) preview.push({ to: chat, text })
    else sends.push(sendMessage(chat, text))
  }

  const isDrawdown = (t: Task) => types.find(y => y.key === t.type)?.kind === 'drawdown'
  const isMonday = new Date((opts.today ?? todayMY()) + 'T00:00:00Z').getUTCDay() === 1

  // ① officers (loan drawdowns have their own countdown below)
  for (const p of people) {
    if (!p.telegram_id || p.status !== 'active') continue
    const mine = open.filter(x => x.t.assignee_id === p.id && !isDrawdown(x.t) && (x.status === 'overdue' || x.status === 'due_soon'))
      .sort((a, b) => a.daysLeft - b.daysLeft)
    if (mine.length) send(p.telegram_id, `⏰ <b>Your tasks needing attention</b>\n${mine.map(x => line(x)).join('\n')}`)
  }

  // ①b loan drawdown countdown → the officer who owns it.
  //     More than 7 days left: weekly (Mondays). 7 days or less, or past the date: every day.
  for (const p of people) {
    if (!p.telegram_id || p.status !== 'active') continue
    const dd = open.filter(x => x.t.assignee_id === p.id && isDrawdown(x.t) && (x.daysLeft <= 7 || isMonday))
      .sort((a, b) => a.daysLeft - b.daysLeft)
    if (!dd.length) continue
    const lines = dd.map(x => {
      const when = x.daysLeft < 0 ? `<b>${-x.daysLeft} day${x.daysLeft === -1 ? "" : "s"} PAST drawdown date</b>`
        : x.daysLeft === 0 ? '<b>drawdown TODAY</b>'
        : `<b>${x.daysLeft} day${x.daysLeft === 1 ? '' : 's'}</b> to drawdown`
      const ck = checklistSummary(x.t.checklist)
      const todo = ck.pending.length ? `\n   Outstanding: ${ck.pending.map(c => esc(c.label)).join(', ')}` : (ck.total ? '\n   ✅ Checklist complete' : '')
      return `• ${esc(x.t.client)} — ${when} (${dayName(x.t.due_date)})${todo}`
    })
    send(p.telegram_id, `🏦 <b>Loan drawdown countdown</b>\n${lines.join('\n')}`)
  }

  // ①c Organisation Committee: daily from ${OC_REMIND_DAYS} days before the OC date → admins + the officer's team lead.
  const today = opts.today ?? todayMY()
  const oc = open.filter(x => x.t.oc_date).map(x => ({ ...x, ocLeft: daysBetween(today, x.t.oc_date!) }))
    .filter(x => x.ocLeft >= 0 && x.ocLeft <= OC_REMIND_DAYS).sort((a, b) => a.ocLeft - b.ocLeft)
  if (oc.length) {
    const teamOf = (id: number) => people.find(p => p.id === id)?.team_id ?? null
    for (const r of people.filter(p => p.telegram_id && p.status === 'active' && (p.role === 'admin' || p.is_lead))) {
      const mine = oc.filter(x => r.role === 'admin' || (r.team_id != null && teamOf(x.t.assignee_id) === r.team_id))
      if (!mine.length) continue
      const lines = mine.map(x => `• <b>${esc(x.t.client)}</b> · ${esc(name(x.t.assignee_id))} — ${typeLabel(x.t.type)}: OC ${x.ocLeft === 0 ? '<b>TODAY</b>' : `in <b>${x.ocLeft} day${x.ocLeft === 1 ? '' : 's'}</b>`} (${x.t.oc_date})`)
      send(r.telegram_id!, `🏛 <b>Organisation Committee coming up</b>\n${lines.join('\n')}`)
    }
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

  if (opts.dryRun) return { sent: 0, overdue: overdue.length, preview }
  const results = await Promise.allSettled(sends)
  return { sent: results.filter(r => r.status === 'fulfilled').length, overdue: overdue.length }
}
