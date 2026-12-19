'use server'
import { revalidatePath } from 'next/cache'
import { getCurrentUser, logActivity } from '@/lib/auth'
import { getMe } from '@/lib/team'
import { createBill, deleteBill, setPaid, updateBill, type BillInput } from '@/lib/bills'

type Result = { ok: boolean; message: string; id?: number }
async function me() {
  const u = await getCurrentUser()
  if (!u) throw new Error('Please sign in again.')
  return getMe(u)
}
async function done(r: Result, m: { id: number; name: string }, action: string): Promise<Result> {
  if (r.ok) { await logActivity(m, action, r.message); revalidatePath('/bills') }
  return r
}
export async function createBillAction(input: BillInput) { const m = await me(); return done(await createBill(m, input), m, 'Created bill (555)') }
export async function updateBillAction(id: number, input: BillInput) { const m = await me(); return done(await updateBill(m, id, input), m, 'Edited bill (555)') }
export async function deleteBillAction(id: number) { const m = await me(); return done(await deleteBill(m, id), m, 'Deleted bill (555)') }
export async function setPaidAction(personId: number, paid: boolean) { const m = await me(); return done(await setPaid(m, personId, paid), m, paid ? 'Marked bill paid' : 'Marked bill unpaid') }

import { approveShots, bumpShots, createShotTab, deleteShotTab, setShotsPaid, type ShotInput } from '@/lib/shots'
export async function createShotTabAction(input: ShotInput) { const m = await me(); return done(await createShotTab(m, input), m, 'Opened shots tab (555)') }
export async function deleteShotTabAction(id: number) { const m = await me(); return done(await deleteShotTab(m, id), m, 'Deleted shots tab (555)') }
export async function bumpShotsAction(personId: number, delta: number) { const m = await me(); const r = await bumpShots(m, personId, delta); if (r.ok) revalidatePath('/bills'); return r }
export async function approveShotsAction(personId: number, on: boolean) { const m = await me(); return done(await approveShots(m, personId, on), m, on ? 'Approved shots (555)' : 'Un-approved shots (555)') }
export async function shotsPaidAction(personId: number) { const m = await me(); return done(await setShotsPaid(m, personId), m, 'Marked shots paid (555)') }
