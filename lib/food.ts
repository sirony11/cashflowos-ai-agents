import 'server-only'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import type { Me } from '@/lib/team'

// Lunch spots. Admin, team leads and officers can add / edit / remove any place. One like or dislike each.
// A place with MORE than 5 dislikes is removed automatically. One food photo per place.
export const MAX_DISLIKES = 5
export type Place = { id: number; name: string; area: string | null; note: string | null; added_by_name: string | null; photo_v: number | null; likes: number; dislikes: number; mine: number }
export type PlaceInput = { name: string; area?: string; note?: string; photo?: string | null }   // photo: undefined = keep, null = remove
type R = { ok: boolean; message: string }

const viewer: R = { ok: false, message: 'Viewers can\'t change the food list.' }

export async function getPlaces(meId: number): Promise<Place[]> {
  if (!supabaseConfigured) return []
  const [{ data: p }, { data: v }, { data: u }, { data: ph }] = await Promise.all([
    supabase.from('food_places').select('id,name,area,note,added_by,updated_at'),
    supabase.from('food_votes').select('place_id,user_id,vote'),
    supabase.from('app_users').select('id,name'),
    supabase.from('food_places').select('id').not('photo', 'is', null),
  ])
  const hasPhoto = new Set((ph ?? []).map((x: any) => x.id))
  return ((p ?? []) as any[]).map(x => {
    const votes = ((v ?? []) as any[]).filter(y => y.place_id === x.id)
    return {
      id: x.id, name: x.name, area: x.area, note: x.note,
      added_by_name: ((u ?? []) as any[]).find(y => y.id === x.added_by)?.name ?? null,
      photo_v: hasPhoto.has(x.id) ? new Date(x.updated_at).getTime() : null,
      likes: votes.filter(y => y.vote === 1).length, dislikes: votes.filter(y => y.vote === -1).length,
      mine: votes.find(y => y.user_id === meId)?.vote ?? 0,
    }
  }).sort((a, b) => (b.likes - b.dislikes) - (a.likes - a.dislikes) || b.id - a.id)
}

function clean(input: PlaceInput): { error: string } | { row: Record<string, string | null> } {
  const name = (input.name ?? '').trim()
  if (!name || name.length > 60) return { error: 'Give the place a name (up to 60 characters).' }
  const row: Record<string, string | null> = { name, area: (input.area ?? '').trim().slice(0, 100) || null, note: (input.note ?? '').trim().slice(0, 200) || null }
  if (input.photo !== undefined) {
    if (input.photo !== null && (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(input.photo) || input.photo.length > 400_000)) return { error: 'That picture could not be used. Try another.' }
    row.photo = input.photo
  }
  return { row }
}

export async function savePlace(me: Me, id: number | null, input: PlaceInput): Promise<R> {
  if (me.role === 'viewer') return viewer
  const c = clean(input)
  if ('error' in c) return { ok: false, message: c.error }
  if (id == null) {
    const { error } = await supabase.from('food_places').insert({ ...c.row, added_by: me.id })
    return error ? { ok: false, message: error.message } : { ok: true, message: `${c.row.name} added.` }
  }
  const { data, error } = await supabase.from('food_places').update({ ...c.row, updated_at: new Date().toISOString() }).eq('id', id).select('id')
  if (error) return { ok: false, message: error.message }
  return data?.length ? { ok: true, message: `${c.row.name} updated.` } : { ok: false, message: 'That place is no longer on the list.' }
}

export async function removePlace(me: Me, id: number): Promise<R> {
  if (me.role === 'viewer') return viewer
  const { data, error } = await supabase.from('food_places').delete().eq('id', id).select('name')
  if (error) return { ok: false, message: error.message }
  return { ok: true, message: data?.length ? `${data[0].name} removed.` : 'Already removed.' }
}

// vote: 1 like, -1 dislike. Tapping the same one again takes it back.
export async function votePlace(me: Me, id: number, vote: 1 | -1): Promise<R> {
  if (me.role === 'viewer') return viewer
  if (vote !== 1 && vote !== -1) return { ok: false, message: 'Unknown vote.' }
  const { data: p } = await supabase.from('food_places').select('name').eq('id', id).maybeSingle()
  if (!p) return { ok: false, message: 'That place is no longer on the list.' }
  const { data: had } = await supabase.from('food_votes').select('vote').eq('place_id', id).eq('user_id', me.id).maybeSingle()
  const { error } = had?.vote === vote
    ? await supabase.from('food_votes').delete().eq('place_id', id).eq('user_id', me.id)
    : await supabase.from('food_votes').upsert({ place_id: id, user_id: me.id, vote }, { onConflict: 'place_id,user_id' })
  if (error) return { ok: false, message: error.message }
  const { data: d } = await supabase.from('food_votes').select('user_id').eq('place_id', id).eq('vote', -1)
  if ((d?.length ?? 0) > MAX_DISLIKES) {
    await supabase.from('food_places').delete().eq('id', id)
    return { ok: true, message: `${p.name} got more than ${MAX_DISLIKES} dislikes and was removed.` }
  }
  return { ok: true, message: '' }
}
