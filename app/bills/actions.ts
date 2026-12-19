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
