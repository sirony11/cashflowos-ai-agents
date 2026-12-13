import { supabase, supabaseConfigured } from '@/lib/supabase'

// Sticky notes: private to each user (only the owner can read or change them).
export type Note = { id: number; text: string; color: string; updated_at: string }
export const NOTE_COLORS = ['yellow', 'pink', 'green', 'blue'] as const
const MAX_NOTES = 30, MAX_LEN = 500

export async function myNotes(userId: number): Promise<Note[]> {
  if (!supabaseConfigured) return []
  const { data } = await supabase.from('sticky_notes').select('id,text,color,updated_at').eq('user_id', userId).order('created_at', { ascending: false })
  return (data ?? []) as Note[]
}
export async function addNote(userId: number): Promise<{ ok: boolean; message: string; note?: Note }> {
  const { count } = await supabase.from('sticky_notes').select('id', { count: 'exact', head: true }).eq('user_id', userId)
  if ((count ?? 0) >= MAX_NOTES) return { ok: false, message: `Up to ${MAX_NOTES} notes — remove one first.` }
  const { data, error } = await supabase.from('sticky_notes').insert({ user_id: userId, text: '' }).select('id,text,color,updated_at').single()
  return error ? { ok: false, message: 'Could not add the note.' } : { ok: true, message: 'Note added.', note: data as Note }
}
export async function saveNote(userId: number, id: number, patch: { text?: string; color?: string }) {
  const upd: Record<string, string> = { updated_at: new Date().toISOString() }
  if (patch.text !== undefined) upd.text = String(patch.text).slice(0, MAX_LEN)
  if (patch.color !== undefined && (NOTE_COLORS as readonly string[]).includes(patch.color)) upd.color = patch.color
  const { error } = await supabase.from('sticky_notes').update(upd).eq('id', id).eq('user_id', userId)
  return { ok: !error, message: error ? 'Could not save.' : 'Saved.' }
}
export async function removeNote(userId: number, id: number) {
  const { error } = await supabase.from('sticky_notes').delete().eq('id', id).eq('user_id', userId)
  return { ok: !error, message: error ? 'Could not remove.' : 'Removed.' }
}
