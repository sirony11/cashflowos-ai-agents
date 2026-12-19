import 'server-only'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { sendMessage } from '@/lib/telegram'
import { todayMY, type Me } from '@/lib/team'

export type ShotPerson = { id: number; user_id: number; name: string; shots: number; approved: boolean; paid_at: string | null }
export type ShotTab = { id: number; title: string; tab_date: string; created_by: number | null; host_name: string; people: ShotPerson[] }
export type ShotInput = { title: string; date: string; userIds: number[] }
const sh = (n: number) => `${Math.abs(n)} shot${Math.abs(n) === 1 ? '' : 's'}`
type R = { ok: boolean; message: string; id?: number }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const APP = 'https://soarhighos.vercel.app'
const DAY = /^\d{4}-\d{2}-\d{2}$/
const MAX_SHOTS = 99   // counts run from -99 to +99: positive = they owe the host, negative = the host owes them

// privacy: ONLY the host and the people on that tab (not even the admin)
export async function getShotTabs(me: Me): Promise<ShotTab[]> {
  if (!supabaseConfigured) return []
  const [{ data: t }, { data: p }, { data: u }] = await Promise.all([
    supabase.from('shot_tabs').select('*').order('tab_date', { ascending: false }).order('id', { ascending: false }),
    supabase.from('shot_people').select('*').order('id'),
    supabase.from('app_users').select('id,name'),
  ])
  const name = (id: number | null) => (u ?? []).find((x: any) => x.id === id)?.name ?? 'Someone'
  return ((t ?? []) as any[]).map(x => ({
    id: x.id, title: x.title, tab_date: x.tab_date,
    created_by: x.created_by, host_name: name(x.created_by),
    people: ((p ?? []) as any[]).filter(y => y.tab_id === x.id).map(y => ({ id: y.id, user_id: y.user_id, name: name(y.user_id), shots: y.shots, approved: y.approved, paid_at: y.paid_at })),
  })).filter(x => x.created_by === me.id || x.people.some(y => y.user_id === me.id))
}

async function tg(userId: number | null, text: string) {
  if (!userId) return false
  const { data: u } = await supabase.from('app_users').select('telegram_id,status').eq('id', userId).maybeSingle()
  if (!u?.telegram_id || u.status !== 'active') return false
  await sendMessage(u.telegram_id, text).catch(() => {})
  return true
}

export async function createShotTab(me: Me, input: ShotInput): Promise<R> {
  if (me.role === 'viewer') return { ok: false, message: 'Viewers cannot create shot tabs.' }
  const title = input.title.trim()
  if (!title || title.length > 80) return { ok: false, message: 'Describe the session (up to 80 characters).' }
  const date = DAY.test(input.date) ? input.date : todayMY()
  const ids = [...new Set(input.userIds)].filter(i => i !== me.id)
  if (!ids.length || ids.length > 40) return { ok: false, message: 'Choose 1 to 40 colleagues.' }
  const { data: t, error } = await supabase.from('shot_tabs').insert({ title, tab_date: date, created_by: me.id }).select('id').single()
  if (error || !t) return { ok: false, message: 'Could not save. Try again.' }
  const { error: e2 } = await supabase.from('shot_people').insert(ids.map(user_id => ({ tab_id: t.id, user_id })))
  if (e2) { await supabase.from('shot_tabs').delete().eq('id', t.id); return { ok: false, message: 'Could not save the people. Try again.' } }
  let told = 0, not = 0
  for (const id of ids) {
    const ok = await tg(id, [`🥃 <b>555 — shots tab</b>`, `${esc(title)} (${date})`, `Hosted by ${esc(me.name)}. Tap <b>+</b> to add a shot you owe, <b>−</b> if you are owed one.`,
      `${esc(me.name)} approves the final number.`, `${APP}/bills?s=${t.id}`].join('\n'))
    ok ? told++ : not++
  }
  return { ok: true, id: t.id, message: `Opened "${title}". ${told} told on Telegram.${not ? ` ${not} not on Telegram yet — tell them yourself.` : ''}` }
}

export async function deleteShotTab(me: Me, id: number): Promise<R> {
  const { data: t } = await supabase.from('shot_tabs').select('created_by,title').eq('id', id).maybeSingle()
  if (!t || t.created_by !== me.id) return { ok: false, message: 'Only the host can delete this.' }
  await supabase.from('shot_tabs').delete().eq('id', id)
  return { ok: true, message: `Deleted "${t.title}".` }
}

async function load(personId: number) {
  const { data: p } = await supabase.from('shot_people').select('*').eq('id', personId).maybeSingle()
  if (!p) return null
  const { data: t } = await supabase.from('shot_tabs').select('*').eq('id', p.tab_id).maybeSingle()
  return t ? { p, t } : null
}

// +1 / -1 shot (the person themself while not approved; the host too)
export async function bumpShots(me: Me, personId: number, delta: number): Promise<R> {
  const l = await load(personId); if (!l) return { ok: false, message: 'Not found.' }
  const { p, t } = l
  if (!(p.user_id === me.id || t.created_by === me.id)) return { ok: false, message: 'Not your line.' }
  if (p.approved) return { ok: false, message: 'Already approved — ask the host to un-approve first.' }
  const shots = Math.max(-MAX_SHOTS, Math.min(MAX_SHOTS, p.shots + (delta > 0 ? 1 : -1)))
  if (shots === p.shots) return { ok: false, message: `Limit is ${MAX_SHOTS}.` }
  await supabase.from('shot_people').update({ shots }).eq('id', personId)
  return { ok: true, message: shots === 0 ? 'Even.' : shots > 0 ? `Owes ${sh(shots)}.` : `Owed ${sh(shots)}.` }
}

export async function approveShots(me: Me, personId: number, on: boolean): Promise<R> {
  const l = await load(personId); if (!l) return { ok: false, message: 'Not found.' }
  const { p, t } = l
  if (t.created_by !== me.id) return { ok: false, message: 'Only the host approves shots.' }
  if (on) {
    if (p.approved) return { ok: true, message: 'Already approved.' }
    await supabase.from('shot_people').update({ approved: true, paid_at: p.shots === 0 ? new Date().toISOString() : null }).eq('id', personId)
    const { data: u } = await supabase.from('app_users').select('name').eq('id', p.user_id).maybeSingle()
    if (p.shots !== 0) await tg(p.user_id, [`✅ <b>${esc(me.name)} approved the count</b>`, `${esc(t.title)}: ${p.shots > 0 ? `you owe <b>${sh(p.shots)}</b>` : `you are owed <b>${sh(p.shots)}</b>`} 🥃`, `Tap <b>Shots paid</b> once settled: ${APP}/bills?s=${t.id}`].join('\n'))
    const fin = await finishIfAllPaid(t)
    return { ok: true, message: fin ? `Approved. Everyone is settled — "${t.title}" deleted. 🎉` : `Approved ${u?.name ?? ''}: ${p.shots === 0 ? 'even' : p.shots > 0 ? 'owes ' + sh(p.shots) : 'is owed ' + sh(p.shots)}.` }
  }
  if (p.paid_at && p.shots > 0) return { ok: false, message: 'Already paid — cannot un-approve.' }
  await supabase.from('shot_people').update({ approved: false, paid_at: null }).eq('id', personId)
  return { ok: true, message: 'Un-approved — the count can change again.' }
}

export async function setShotsPaid(me: Me, personId: number): Promise<R> {
  const l = await load(personId); if (!l) return { ok: false, message: 'Not found.' }
  const { p, t } = l
  if (!(p.user_id === me.id || t.created_by === me.id)) return { ok: false, message: 'You can only mark your own.' }
  if (!p.approved) return { ok: false, message: 'The host has not approved your shots yet.' }
  if (p.paid_at) return { ok: true, message: 'Already paid.' }
  await supabase.from('shot_people').update({ paid_at: new Date().toISOString() }).eq('id', personId)
  if (await finishIfAllPaid(t)) return { ok: true, message: `Settled. Everyone has paid — "${t.title}" deleted. 🎉` }
  if (p.user_id === me.id && t.created_by !== me.id) {
    const { data: all } = await supabase.from('shot_people').select('paid_at').eq('tab_id', t.id)
    const done = (all ?? []).filter((x: any) => x.paid_at).length
    await tg(t.created_by, `✅ <b>${esc(me.name)}</b> settled ${p.shots > 0 ? 'the ' + sh(p.shots) + ' they owed you' : 'the ' + sh(p.shots) + ' you owed them'}\n🥃 ${esc(t.title)}\n${done}/${(all ?? []).length} settled`)
  }
  return { ok: true, message: 'Marked settled.' }
}

// when every approved person has paid: summary to the host, then delete
async function finishIfAllPaid(t: any): Promise<boolean> {
  const { data: all } = await supabase.from('shot_people').select('*').eq('tab_id', t.id).order('id')
  const rows = (all ?? []) as any[]
  if (!rows.length || rows.some(x => !x.approved || !x.paid_at)) return false
  const { data: us } = await supabase.from('app_users').select('id,name')
  const nm = (id: number) => (us ?? []).find((x: any) => x.id === id)?.name ?? 'Someone'
  const net = rows.reduce((s, x) => s + x.shots, 0)
  const lines = rows.filter(x => x.shots !== 0).map(x => `• ${esc(nm(x.user_id))}: ${x.shots > 0 ? 'owed you ' : 'you owed '}${sh(x.shots)}`)
  const none = rows.filter(x => x.shots === 0).map(x => esc(nm(x.user_id)))
  await tg(t.created_by, [`🎉 <b>Everyone has paid</b> — 🥃 ${esc(t.title)} (${t.tab_date})`, ...lines, ...(none.length ? [`No shots: ${none.join(', ')}`] : []),
    `<b>Net: ${net === 0 ? 'even' : net > 0 ? sh(net) + ' owed to you' : 'you owed ' + sh(net)}</b> — all settled. The tab has been deleted.`].join('\n'))
  await supabase.from('shot_tabs').delete().eq('id', t.id)
  return true
}
