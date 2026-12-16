'use server'
import { revalidatePath } from 'next/cache'
import { getCurrentUser, logActivity } from '@/lib/auth'
import { getMe } from '@/lib/team'
import { removePlace, savePlace, votePlace, type PlaceInput } from '@/lib/food'

type Result = { ok: boolean; message: string }
async function me() {
  const u = await getCurrentUser()
  if (!u) throw new Error('Please sign in again.')
  return getMe(u)
}
async function done(r: Result, m: { id: number; name: string }, action?: string) {
  if (r.ok) { if (action && r.message) await logActivity(m, action, r.message); revalidatePath('/food') }
  return r
}
export async function savePlaceAction(id: number | null, input: PlaceInput) { const m = await me(); return done(await savePlace(m, id, input), m, id ? 'Edited food place' : 'Added food place') }
export async function removePlaceAction(id: number) { const m = await me(); return done(await removePlace(m, id), m, 'Removed food place') }
export async function votePlaceAction(id: number, vote: 1 | -1) { const m = await me(); return done(await votePlace(m, id, vote), m, 'Food vote') }
