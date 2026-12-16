import { getCurrentUser } from '@/lib/auth'
import { supabase } from '@/lib/supabase'

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentUser())) return new Response('Sign in', { status: 401 })
  const { id } = await params
  const n = new URL(req.url).searchParams.get('n')
  const col = n === '2' ? 'photo2' : n === '3' ? 'photo3' : 'photo'
  const { data } = await supabase.from('food_places').select(col).eq('id', Number(id) || 0).maybeSingle()
  const photo = (data as Record<string, string | null> | null)?.[col]
  if (!photo) return new Response('Not found', { status: 404 })
  return new Response(Buffer.from(photo.split(',')[1], 'base64'), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable' },   // URL carries ?v= so edits show at once
  })
}
