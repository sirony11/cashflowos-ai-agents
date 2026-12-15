'use server'
import { revalidatePath } from 'next/cache'
import { getCurrentUser, logActivity } from '@/lib/auth'
import { getMe } from '@/lib/team'
import { addBay, bookBay, cancelBooking, releaseDays, removeBay, setBayOwner, unreleaseDay } from '@/lib/parking'

type Result = { ok: boolean; message: string }
async function me() {
  const u = await getCurrentUser()
  if (!u) throw new Error('Please sign in again.')
  return getMe(u)
}
async function done(r: Result, m: { id: number; name: string }, action: string): Promise<Result> {
  if (r.ok) { await logActivity(m, action, r.message); revalidatePath('/parking') }
  return r
}
export async function releaseAction(bayId: number, days: string[]) { const m = await me(); return done(await releaseDays(m, bayId, days), m, 'Freed parking') }
export async function unreleaseAction(bayId: number, day: string) { const m = await me(); return done(await unreleaseDay(m, bayId, day), m, 'Took back parking') }
export async function bookAction(bayId: number, day: string) { const m = await me(); return done(await bookBay(m, bayId, day), m, 'Booked parking') }
export async function cancelBookingAction(bayId: number, day: string) { const m = await me(); return done(await cancelBooking(m, bayId, day), m, 'Cancelled parking') }
export async function addBayAction(label: string, ownerId: number | null) { const m = await me(); return done(await addBay(m, label, ownerId), m, 'Added parking bay') }
export async function removeBayAction(bayId: number) { const m = await me(); return done(await removeBay(m, bayId), m, 'Removed parking bay') }
export async function setBayOwnerAction(bayId: number, ownerId: number | null) { const m = await me(); return done(await setBayOwner(m, bayId, ownerId), m, 'Changed bay owner') }
