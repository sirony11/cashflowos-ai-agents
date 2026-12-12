'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { supabase } from '@/lib/supabase'
import { COOKIE, getCurrentUser, hashPassword, logActivity, passwordProblem, sha256, verifyPassword } from '@/lib/auth'

type Result = { ok: boolean; message: string }

export async function savePhoto(dataUrl: string | null): Promise<Result> {
  const me = await getCurrentUser()
  if (!me) return { ok: false, message: 'Please sign in again.' }
  if (dataUrl && (!/^data:image\/(jpeg|png|webp);base64,/.test(dataUrl) || dataUrl.length > 300_000)) {
    return { ok: false, message: 'That picture is too big or not an image.' }
  }
  const { error } = await supabase.from('app_users').update({ photo: dataUrl }).eq('id', me.id)
  if (error) return { ok: false, message: error.message }
  await logActivity(me, dataUrl ? 'Updated profile photo' : 'Removed profile photo')
  revalidatePath('/', 'layout')
  return { ok: true, message: dataUrl ? 'Photo saved.' : 'Photo removed.' }
}

export async function changePassword(current: string, next: string): Promise<Result> {
  const me = await getCurrentUser()
  if (!me) return { ok: false, message: 'Please sign in again.' }
  const { data } = await supabase.from('app_users').select('password_hash').eq('id', me.id).single()
  if (!verifyPassword(current, data?.password_hash ?? null)) return { ok: false, message: 'Your current password is wrong.' }
  const problem = passwordProblem(next)
  if (problem) return { ok: false, message: problem }
  const { error } = await supabase.from('app_users').update({ password_hash: hashPassword(next) }).eq('id', me.id)
  if (error) return { ok: false, message: error.message }
  // Sign out every OTHER device; keep this one.
  const token = (await cookies()).get(COOKIE)?.value ?? ''
  await supabase.from('app_sessions').delete().eq('user_id', me.id).neq('token_hash', sha256(token))
  await logActivity(me, 'Changed password')
  return { ok: true, message: 'Password changed. Other devices were signed out.' }
}
