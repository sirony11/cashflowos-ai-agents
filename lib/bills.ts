import 'server-only'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { sendMessage } from '@/lib/telegram'
import { computeShares, rm, toCents } from '@/lib/bill-math'
import { todayMY, type Me } from '@/lib/team'

export type BillPerson = { id: number; user_id: number | null; name: string; food_cents: number; extra_cents: number; is_payer: boolean; paid_at: string | null }
// A receipt is stored in bill_extras. Each receipt is shared equally by its own people (bill_people ids).
export type BillReceipt = { id: number; label: string; amount_cents: number; people: number[] }
export const MAX_RECEIPTS = 3
export type Bill = { id: number; title: string; bill_date: string; created_by: number | null; payer_name: string; pay_to: string | null; people: BillPerson[]; receipts: BillReceipt[] }
export type BillInput = {
  title: string; date: string; payTo?: string
  people: { userId: number | null; name: string }[]
  receipts: { label: string; amount: string; who: number[] }[]      // who = indexes into people
}
type R = { ok: boolean; message: string; id?: number }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const APP = 'https://soarhighos.vercel.app'
const DAY = /^\d{4}-\d{2}-\d{2}$/

export async function getBills(me: Me): Promise<{ bills: Bill[]; users: { id: number; name: string }[] }> {
  if (!supabaseConfigured) return { bills: [], users: [] }
  const [{ data: b }, { data: p }, { data: e }, { data: ep }, { data: u }] = await Promise.all([
    supabase.from('bills').select('*').order('bill_date', { ascending: false }).order('id', { ascending: false }),
    supabase.from('bill_people').select('*').order('id'),
    supabase.from('bill_extras').select('*').order('id'),
    supabase.from('bill_extra_people').select('*'),
    supabase.from('app_users').select('id,name,status').neq('status', 'disabled').order('name'),
  ])
  const users = (u ?? []) as { id: number; name: string }[]
  const bills = ((b ?? []) as any[]).map(x => {
    const people = ((p ?? []) as BillPerson[] & { bill_id: number }[]).filter((y: any) => y.bill_id === x.id) as BillPerson[]
    const extras = ((e ?? []) as any[]).filter(y => y.bill_id === x.id).map(y => ({
      id: y.id, label: y.label, amount_cents: y.amount_cents,
      people: ((ep ?? []) as any[]).filter(z => z.extra_id === y.id).map(z => z.person_id as number),
    }))
    return { id: x.id, title: x.title, bill_date: x.bill_date, created_by: x.created_by, pay_to: x.pay_to ?? null,
      payer_name: users.find(z => z.id === x.created_by)?.name ?? 'Someone', people, receipts: extras } as Bill
  })
  // privacy: ONLY the person who paid and the people at the meal (not even the admin)
  const mine = bills.filter(x => x.created_by === me.id || x.people.some(y => y.user_id === me.id))
  return { bills: mine, users: users.map(({ id, name }) => ({ id, name })) }
}

function validate(me: Me, input: BillInput) {
  const title = (input.title ?? '').trim()
  if (!title || title.length > 80) return { error: 'Describe the meal (restaurant or dish, up to 80 characters).' }
  const date = DAY.test(input.date) ? input.date : todayMY()
  const people = input.people.map(p => ({ userId: p.userId ?? null, name: p.name.trim().slice(0, 40) })).filter(p => p.name)
  if (people.length < 1 || people.length > 40) return { error: 'Choose who shared the meal (1 to 40 people).' }
  const ids = people.filter(p => p.userId != null).map(p => p.userId)
  if (new Set(ids).size !== ids.length) return { error: 'Someone is listed twice.' }
  if (!input.receipts.length || input.receipts.length > MAX_RECEIPTS) return { error: `Add 1 to ${MAX_RECEIPTS} receipts.` }
  const extras: { label: string; cents: number; who: number[] }[] = []
  for (const [i, x] of input.receipts.entries()) {
    const cents = toCents(x.amount)
    if (cents === null || cents <= 0) return { error: `Receipt ${i + 1}: enter the amount, e.g. 245.50.` }
    const who = [...new Set(x.who)].filter(k => Number.isInteger(k) && k >= 0 && k < people.length)
    if (!who.length) return { error: `Receipt ${i + 1}: choose who shared it.` }
    extras.push({ label: (x.label.trim() || `Receipt ${i + 1}`).slice(0, 40), cents, who })
  }
  const calc = computeShares(0, people.length, extras)
  if (calc.grand <= 0) return { error: 'Enter at least one receipt.' }
  const food = 0
  const payTo = (input.payTo ?? '').trim().slice(0, 200) || null
  const everyone = new Set(extras.flatMap(x => x.who))
  if (everyone.size !== people.length) return { error: 'Someone is on the list but not on any receipt. Remove them or add them to a receipt.' }
  return { title, date, food, people, extras, calc, payTo }
}

async function write(me: Me, billId: number, v: Exclude<ReturnType<typeof validate>, { error: string }>) {
  const { people, extras, calc } = v
  const rows = people.map((p, i) => ({
    bill_id: billId, user_id: p.userId, name: p.name, food_cents: 0, extra_cents: calc.total[i],   // extra_cents = everything this person owes (food_cents kept at 0)
    is_payer: p.userId === me.id, paid_at: p.userId === me.id ? new Date().toISOString() : null,   // the payer has already paid
  }))
  const { data: pp, error } = await supabase.from('bill_people').insert(rows).select('id').order('id')
  if (error || !pp) return error?.message ?? 'Could not save the people.'
  if (extras.length) {
    const { data: ee, error: e2 } = await supabase.from('bill_extras').insert(extras.map(x => ({ bill_id: billId, label: x.label, amount_cents: x.cents }))).select('id').order('id')
    if (e2 || !ee) return e2?.message ?? 'Could not save the extras.'
    const links = extras.flatMap((x, k) => x.who.map(i => ({ extra_id: ee[k].id, person_id: pp[i].id })))
    const { error: e3 } = await supabase.from('bill_extra_people').insert(links)
    if (e3) return e3.message
  }
  return null
}

async function notifyShares(me: Me, billId: number, title: string, updated: boolean, v: Exclude<ReturnType<typeof validate>, { error: string }>) {
  const ids = v.people.map(p => p.userId).filter((x): x is number => x != null && x !== me.id)
  if (!ids.length) return { told: 0, noTelegram: 0 }
  const { data } = await supabase.from('app_users').select('id,telegram_id,status').in('id', ids)
  const tg = new Map(((data ?? []) as any[]).map(x => [x.id, x]))
  let told = 0, noTelegram = 0
  await Promise.allSettled(v.people.map(async (p, i) => {
    if (p.userId == null || p.userId === me.id) return
    const u = tg.get(p.userId)
    if (!u?.telegram_id || u.status !== 'active') { noTelegram++; return }
    const lines = v.extras.map((x, k) => v.calc.byExtra[k][i] > 0 ? `• ${esc(x.label)} (÷${x.who.length}): ${rm(v.calc.byExtra[k][i])}` : '').filter(Boolean)
    const text = [
      `🧮 <b>555 — ${updated ? 'bill updated' : 'you are sharing a bill'}</b>`,
      `🍽️ ${esc(v.title)} (${v.date})`,
      `${esc(me.name)} paid ${rm(v.calc.grand)} first.`,
      `<b>Your share: ${rm(v.calc.total[i])}</b>`,
      ...lines,
      ...(v.payTo ? [`🏦 <b>Pay to:</b> ${esc(v.payTo)}`] : [`Pay ${esc(me.name)} directly.`]),
      `Then tap <b>Paid</b>: ${APP}/bills?b=${billId}`,
    ].join('\n')
    await sendMessage(u.telegram_id, text).then(() => { told++ }).catch(() => { noTelegram++ })
  }))
  return { told, noTelegram }
}

const told = (t: { told: number; noTelegram: number }) =>
  (t.told ? ` ${t.told} told on Telegram.` : '') + (t.noTelegram ? ` ${t.noTelegram} not on Telegram yet — tell them yourself.` : '')

export async function createBill(me: Me, input: BillInput): Promise<R> {
  if (me.role === 'viewer') return { ok: false, message: 'Viewers can\'t create bills.' }
  const v = validate(me, input)
  if ('error' in v) return { ok: false, message: v.error! }
  const { data: bill, error } = await supabase.from('bills').insert({ title: v.title, bill_date: v.date, created_by: me.id, food_cents: v.food, pay_to: v.payTo }).select('id').single()
  if (error || !bill) return { ok: false, message: error?.message ?? 'Could not save the bill.' }
  const err = await write(me, bill.id, v)
  if (err) { await supabase.from('bills').delete().eq('id', bill.id); return { ok: false, message: err } }
  const t = await notifyShares(me, bill.id, v.title, false, v)
  return { ok: true, id: bill.id, message: `Saved "${v.title}" — ${rm(v.calc.grand)} split ${v.people.length} ways.${told(t)}` }
}

async function loadOwn(me: Me, billId: number) {
  const { data: b } = await supabase.from('bills').select('id,created_by,title').eq('id', billId).maybeSingle()
  if (!b) return { error: 'That bill no longer exists.' as const }
  if (b.created_by !== me.id) return { error: 'Only the person who paid can change this bill.' as const }
  return { bill: b as { id: number; created_by: number | null; title: string } }
}

// Editing is blocked once anyone (other than the payer) has marked paid — otherwise the amounts would change under them.
export async function updateBill(me: Me, billId: number, input: BillInput): Promise<R> {
  const own = await loadOwn(me, billId); if ('error' in own) return { ok: false, message: own.error! }
  const { data: paid } = await supabase.from('bill_people').select('id').eq('bill_id', billId).eq('is_payer', false).not('paid_at', 'is', null)
  if (paid?.length) return { ok: false, message: 'Someone has already paid, so the amounts are locked. Delete the bill and create a new one if it is wrong.' }
  const v = validate(me, input); if ('error' in v) return { ok: false, message: v.error! }
  await supabase.from('bill_extras').delete().eq('bill_id', billId)
  await supabase.from('bill_people').delete().eq('bill_id', billId)
  const { error } = await supabase.from('bills').update({ title: v.title, bill_date: v.date, food_cents: v.food, pay_to: v.payTo }).eq('id', billId)
  if (error) return { ok: false, message: error.message }
  const err = await write(me, billId, v); if (err) return { ok: false, message: err }
  const t = await notifyShares(me, billId, v.title, true, v)
  return { ok: true, id: billId, message: `Updated "${v.title}" — ${rm(v.calc.grand)} split ${v.people.length} ways.${told(t)}` }
}

export async function deleteBill(me: Me, billId: number): Promise<R> {
  const own = await loadOwn(me, billId); if ('error' in own) return { ok: false, message: own.error! }
  const { error } = await supabase.from('bills').delete().eq('id', billId)
  return error ? { ok: false, message: error.message } : { ok: true, message: `"${own.bill.title}" deleted.` }
}

// A person marks themselves paid (or the payer marks anyone, e.g. a guest or someone who paid cash).
export async function setPaid(me: Me, personId: number, paid: boolean): Promise<R> {
  const { data: p } = await supabase.from('bill_people').select('*').eq('id', personId).maybeSingle()
  if (!p) return { ok: false, message: 'That line no longer exists.' }
  const { data: b } = await supabase.from('bills').select('id,title,created_by').eq('id', p.bill_id).maybeSingle()
  if (!b) return { ok: false, message: 'That bill no longer exists.' }
  const isPayer = b.created_by === me.id
  if (!(p.user_id === me.id || isPayer)) return { ok: false, message: 'You can only mark your own share.' }
  if (p.is_payer) return { ok: false, message: `${p.name} paid the bill, so there is nothing to settle.` }
  const { error } = await supabase.from('bill_people').update({ paid_at: paid ? new Date().toISOString() : null }).eq('id', personId)
  if (error) return { ok: false, message: error.message }
  const { data: all } = await supabase.from('bill_people').select('paid_at,is_payer,food_cents,extra_cents').eq('bill_id', b.id)
  const owing = (all ?? []).filter((x: any) => !x.is_payer), settled = owing.filter((x: any) => x.paid_at).length
  const amount = p.food_cents + p.extra_cents
  const everyone = paid && owing.length > 0 && settled === owing.length
  const grand = (all ?? []).reduce((t: number, x: any) => t + x.food_cents + x.extra_cents, 0)
  const creator = b.created_by && b.created_by !== me.id
    ? (await supabase.from('app_users').select('telegram_id,status').eq('id', b.created_by).maybeSingle()).data : null
  const canTell = !!(creator?.telegram_id && creator.status === 'active')
  if (everyone) {                       // all settled → tell the payer, then delete the bill (it is private and no longer needed)
    if (canTell) await sendMessage(creator!.telegram_id!, `🎉 <b>Everyone has paid</b> — ${esc(b.title)}\n${esc(p.name)} was the last (${rm(amount)}). Total ${rm(grand)} is all settled.\nThe bill has been deleted.`).catch(() => {})
    await supabase.from('bills').delete().eq('id', b.id)
    return { ok: true, message: `${p.name} paid (${rm(amount)}). Everyone has paid — "${b.title}" has been deleted. 🎉` }
  }
  if (paid && p.user_id === me.id && canTell)     // tell the person who paid up front
    await sendMessage(creator!.telegram_id!, `✅ <b>${esc(p.name)}</b> paid you ${rm(amount)}\n🍽️ ${esc(b.title)}\n${settled}/${owing.length} settled\n${APP}/bills?b=${b.id}`).catch(() => {})
  if (!paid && p.user_id === me.id && canTell)    // they un-clicked Paid: tell the person who paid
    await sendMessage(creator!.telegram_id!, `↩️ <b>${esc(p.name)}</b> marked <b>unpaid</b> (${rm(amount)})\n🍽️ ${esc(b.title)}\n${settled}/${owing.length} settled\n${APP}/bills?b=${b.id}`).catch(() => {})
  if (!paid && isPayer && p.user_id && p.user_id !== me.id) {   // the payer un-ticked them: tell that person
    const { data: u } = await supabase.from('app_users').select('telegram_id,status').eq('id', p.user_id).maybeSingle()
    if (u?.telegram_id && u.status === 'active')
      await sendMessage(u.telegram_id, `↩️ <b>${esc(me.name)}</b> marked your share <b>unpaid</b> (${rm(amount)})\n🍽️ ${esc(b.title)}\nIf you have already paid, check with ${esc(me.name)}.\n${APP}/bills?b=${b.id}`).catch(() => {})
  }
  return { ok: true, message: paid ? `${p.name} marked paid (${rm(amount)}). ${settled}/${owing.length} settled.` : `${p.name} marked unpaid.` }
}
