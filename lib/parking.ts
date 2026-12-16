import 'server-only'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { sendMessage } from '@/lib/telegram'
import { addDays, todayMY, type Me } from '@/lib/team'

// Reserved parking. A bay has an owner. The owner "frees" a date (not coming in),
// anyone else can then book that bay for that date. One booking per bay per day,
// and one bay per person per day. Traffic light for a bay on a date:
//   🔴 owner using it (not freed) · 🟢 freed, available · 🟠 freed and booked.
// A bay with no owner can't be booked until an admin assigns one.
export type Bay = { id: number; label: string; owner_id: number | null; owner_name: string | null }
export type Release = { bay_id: number; day: string }
export type Booking = { bay_id: number; day: string; booked_by: number; booker_name: string }
export type PUser = { id: number; name: string }
type R = { ok: boolean; message: string }

const DAY = /^\d{4}-\d{2}-\d{2}$/
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nice = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' })
const APP = 'https://soarhighos.vercel.app'

type Person = { id: number; name: string; role: string; status: string; telegram_id: string | null }
async function people(): Promise<Person[]> {
  const { data } = await supabase.from('app_users').select('id,name,role,status,telegram_id').neq('status', 'disabled')
  return (data ?? []) as Person[]
}

export async function getParking(from: string, to: string) {
  if (!supabaseConfigured) return { bays: [] as Bay[], releases: [] as Release[], bookings: [] as Booking[], users: [] as PUser[] }
  const [{ data: b }, { data: r }, { data: k }, ppl] = await Promise.all([
    supabase.from('parking_bays').select('id,label,owner_id').order('label'),
    supabase.from('parking_releases').select('bay_id,day').gte('day', from).lte('day', to),
    supabase.from('parking_bookings').select('bay_id,day,booked_by').gte('day', from).lte('day', to),
    people(),
  ])
  const name = (id: number | null) => ppl.find(p => p.id === id)?.name ?? null
  return {
    bays: ((b ?? []) as { id: number; label: string; owner_id: number | null }[]).map(x => ({ ...x, owner_name: name(x.owner_id) })) as Bay[],
    releases: (r ?? []) as Release[],
    bookings: ((k ?? []) as { bay_id: number; day: string; booked_by: number }[]).map(x => ({ ...x, booker_name: name(x.booked_by) ?? 'Someone' })) as Booking[],
    users: ppl.filter(p => p.status !== 'invited' || true).map(p => ({ id: p.id, name: p.name })).sort((a, b) => a.name.localeCompare(b.name)) as PUser[],
  }
}

async function loadBay(id: number) {
  const { data } = await supabase.from('parking_bays').select('id,label,owner_id').eq('id', id).maybeSingle()
  return data as { id: number; label: string; owner_id: number | null } | null
}
const canActOn = (me: Me, owner: number | null) => me.role === 'admin' || owner === me.id
const validDays = (days: string[]) => days.length > 0 && days.length <= 10 && days.every(d => DAY.test(d) && d >= todayMY())

// Owner frees one or more dates → everybody else (can book) gets ONE Telegram message.
export async function releaseDays(me: Me, bayId: number, days: string[]): Promise<R> {
  if (me.role === 'viewer') return { ok: false, message: 'Viewers can\'t change parking.' }
  if (!validDays(days)) return { ok: false, message: 'Pick dates from today onwards.' }
  const bay = await loadBay(bayId)
  if (!bay) return { ok: false, message: 'Bay not found.' }
  if (!canActOn(me, bay.owner_id)) return { ok: false, message: 'Only the bay\'s owner can free it.' }
  const { data: have } = await supabase.from('parking_releases').select('day').eq('bay_id', bayId).in('day', days)
  const had = new Set((have ?? []).map((x: { day: string }) => x.day))
  const fresh = [...new Set(days)].filter(d => !had.has(d)).sort()
  if (!fresh.length) return { ok: true, message: `${bay.label} is already free on ${days.length === 1 ? nice(days[0]) : 'those dates'}.` }
  const { error } = await supabase.from('parking_releases').insert(fresh.map(day => ({ bay_id: bayId, day, released_by: me.id })))
  if (error) return { ok: false, message: error.message }

  const ppl = await people()
  const owner = ppl.find(p => p.id === bay.owner_id)?.name ?? me.name
  const text = `🅿️ <b>Parking free: ${esc(bay.label)}</b>\n${esc(owner)} is not in on ${fresh.map(nice).map(esc).join(', ')}.\nBook it before someone else does:\n${APP}/parking?d=${fresh[0]}`
  const to = ppl.filter(p => p.telegram_id && p.status === 'active' && p.role !== 'viewer' && p.id !== me.id && p.id !== bay.owner_id)
  await Promise.allSettled(to.map(p => sendMessage(p.telegram_id!, text)))
  return { ok: true, message: `${bay.label} freed on ${fresh.map(nice).join(', ')}. ${to.length} colleague${to.length === 1 ? '' : 's'} told on Telegram.` }
}

export async function unreleaseDay(me: Me, bayId: number, day: string): Promise<R> {
  if (me.role === 'viewer') return { ok: false, message: 'Viewers can\'t change parking.' }
  if (!DAY.test(day) || day < todayMY()) return { ok: false, message: 'That date has passed.' }
  const bay = await loadBay(bayId)
  if (!bay) return { ok: false, message: 'Bay not found.' }
  if (!canActOn(me, bay.owner_id)) return { ok: false, message: 'Only the bay\'s owner can do that.' }
  const { data: bk } = await supabase.from('parking_bookings').select('booked_by').eq('bay_id', bayId).eq('day', day).maybeSingle()
  if (bk) {
    const who = (await people()).find(p => p.id === bk.booked_by)?.name ?? 'a colleague'
    return { ok: false, message: `${bay.label} is already booked by ${who} on ${nice(day)}. Ask them to cancel first.` }
  }
  const { error } = await supabase.from('parking_releases').delete().eq('bay_id', bayId).eq('day', day)
  return error ? { ok: false, message: error.message } : { ok: true, message: `${bay.label} is yours again on ${nice(day)}.` }
}

export async function bookBay(me: Me, bayId: number, day: string): Promise<R> {
  if (me.role === 'viewer') return { ok: false, message: 'Viewers can\'t book parking.' }
  if (!DAY.test(day) || day < todayMY()) return { ok: false, message: 'Pick today or a later date.' }
  const bay = await loadBay(bayId)
  if (!bay) return { ok: false, message: 'Bay not found.' }
  if (bay.owner_id == null) return { ok: false, message: `${bay.label} has no owner yet, so it can\'t be booked.` }
  if (bay.owner_id === me.id) return { ok: false, message: 'That\'s your own bay — just leave it un-freed.' }
  const { data: rel } = await supabase.from('parking_releases').select('id').eq('bay_id', bayId).eq('day', day).maybeSingle()
  if (!rel) return { ok: false, message: `${bay.label}'s owner is using it on ${nice(day)}.` }
  const { data: mine } = await supabase.from('parking_bookings').select('bay_id').eq('booked_by', me.id).eq('day', day).maybeSingle()
  if (mine) {
    const b = await loadBay(mine.bay_id)
    return { ok: false, message: `You already have ${b?.label ?? 'a bay'} on ${nice(day)}. Cancel it first to switch.` }
  }
  const { error } = await supabase.from('parking_bookings').insert({ bay_id: bayId, day, booked_by: me.id })
  if (error) {
    if (error.code === '23505') {
      const { data: bk } = await supabase.from('parking_bookings').select('booked_by').eq('bay_id', bayId).eq('day', day).maybeSingle()
      const who = (await people()).find(p => p.id === bk?.booked_by)?.name ?? 'someone else'
      return { ok: false, message: `Too late — ${who} just booked ${bay.label} for ${nice(day)}.` }
    }
    return { ok: false, message: error.message }
  }
  const owner = (await people()).find(p => p.id === bay.owner_id)
  if (owner?.telegram_id && owner.status === 'active')
    await sendMessage(owner.telegram_id, `✅ <b>${esc(me.name)}</b> booked your bay <b>${esc(bay.label)}</b> on ${esc(nice(day))}.`).catch(() => {})
  return { ok: true, message: `Booked ${bay.label} for ${nice(day)}.` }
}

export async function cancelBooking(me: Me, bayId: number, day: string): Promise<R> {
  if (!DAY.test(day) || day < todayMY()) return { ok: false, message: 'That date has passed.' }
  const { data: bk } = await supabase.from('parking_bookings').select('booked_by').eq('bay_id', bayId).eq('day', day).maybeSingle()
  if (!bk) return { ok: false, message: 'No booking to cancel.' }
  if (bk.booked_by !== me.id && me.role !== 'admin') return { ok: false, message: 'Only the person who booked it can cancel.' }
  const { error } = await supabase.from('parking_bookings').delete().eq('bay_id', bayId).eq('day', day)
  return error ? { ok: false, message: error.message } : { ok: true, message: `Booking cancelled — the bay is free again on ${nice(day)}.` }
}

export async function addBay(me: Me, label: string, ownerId: number | null): Promise<R> {
  if (me.role === 'viewer') return { ok: false, message: 'Viewers can\'t manage bays.' }
  if (me.role !== 'admin' && ownerId !== me.id) return { ok: false, message: 'You can only add your own bay.' }
  if (!ownerId) return { ok: false, message: 'Choose who owns this bay.' }
  const l = label.trim()
  if (!l || l.length > 20) return { ok: false, message: 'Give the bay a short label (up to 20 characters).' }
  const { error } = await supabase.from('parking_bays').insert({ label: l, owner_id: ownerId })
  if (error) return { ok: false, message: error.code === '23505' ? `Bay ${l} already exists.` : error.message }
  return { ok: true, message: `Bay ${l} added.` }
}
export async function removeBay(me: Me, bayId: number): Promise<R> {
  if (me.role === 'viewer') return { ok: false, message: 'Viewers can\'t manage bays.' }
  const bay = await loadBay(bayId)
  if (!bay) return { ok: false, message: 'Bay not found.' }
  if (!canActOn(me, bay.owner_id)) return { ok: false, message: 'You can only remove your own bay.' }
  const { error } = await supabase.from('parking_bays').delete().eq('id', bayId)
  return error ? { ok: false, message: error.message } : { ok: true, message: `Bay ${bay?.label ?? ''} removed.` }
}
export async function setBayOwner(me: Me, bayId: number, ownerId: number | null): Promise<R> {
  if (me.role !== 'admin') return { ok: false, message: 'Only the admin can change a bay\'s owner.' }
  const { error } = await supabase.from('parking_bays').update({ owner_id: ownerId }).eq('id', bayId)
  return error ? { ok: false, message: error.message } : { ok: true, message: 'Owner updated.' }
}

export const weekdaysOf = (iso: string) => {            // Mon–Fri of the week containing iso, today onwards
  const d = new Date(iso + 'T00:00:00Z'); const dow = (d.getUTCDay() + 6) % 7
  const mon = addDays(iso, -dow)
  return [0, 1, 2, 3, 4].map(i => addDays(mon, i)).filter(x => x >= todayMY())
}
