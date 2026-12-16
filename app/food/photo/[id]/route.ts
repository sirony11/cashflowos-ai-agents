import { getCurrentUser } from '@/lib/auth'
import { supabase } from '@/lib/supabase'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentUser())) return new Response('Sign in', { status: 401 })
  const { id } = await params
  const { data } = await supabase.from('food_places').select('photo').eq('id', Number(id) || 0).maybeSingle()
  if (!data?.photo) return new Response('Not found', { status: 404 })
  return new Response(Buffer.from(data.photo.split(',')[1], 'base64'), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable' },   // URL carries ?v= so edits show at once
  })
}
