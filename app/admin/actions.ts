'use server'

// Admin-only user management. Every action re-checks the caller is an active Admin
// on the server — hiding the tab is not the security, this is.
import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import {
  deleteUserSessions, getCurrentUser, issueLink, logActivity, type AppUser, type Role,
} from '@/lib/auth'

type Result = { ok: boolean; message: string; token?: string }
const ROLES: Role[] = ['admin', 'staff', 'viewer']

async function requireAdmin(): Promise<AppUser> {
  const me = await getCurrentUser()
  if (!me || me.role !== 'admin') throw new Error('Only an Admin can do that.')
  return me
}

async function getUser(id: number) {
  const { data } = await supabase.from('app_users').select('id,name,email,role,status').eq('id', id).maybeSingle()
  return data as Pick<AppUser, 'id' | 'name' | 'email' | 'role' | 'status'> | null
}

const done = (message: string, token?: string): Result => {
  revalidatePath('/admin')
  return { ok: true, message, token }
}

export async function inviteUser(name: string, email: string, role: Role, teamId: number | null = null, isLead = false): Promise<Result> {
  const me = await requireAdmin()
  name = name.trim(); email = email.trim().toLowerCase()
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { ok: false, message: 'Enter a name and a valid email.' }
  if (!ROLES.includes(role)) return { ok: false, message: 'Pick a role.' }
  const { data, error } = await supabase.from('app_users')
    .insert({ name, email, role, status: 'invited', team_id: teamId, is_lead: teamId ? isLead : false }).select('id').single()
  if (error) return { ok: false, message: error.code === '23505' ? 'That email is already a user.' : error.message }
  const token = await issueLink(data.id)
  await logActivity(me, 'Invited user', `${name} (${email}) as ${role}`)
  return done(`Invite created for ${name}.`, token)
}

export async function resetLink(id: number): Promise<Result> {
  const me = await requireAdmin()
  const u = await getUser(id)
  if (!u) return { ok: false, message: 'User not found.' }
  const token = await issueLink(id)
  await logActivity(me, u.status === 'invited' ? 'New invite link' : 'Password reset link', u.name)
  return done(`New link for ${u.name}.`, token)
}

export async function setRole(id: number, role: Role): Promise<Result> {
  const me = await requireAdmin()
  if (!ROLES.includes(role)) return { ok: false, message: 'Unknown role.' }
  if (id === me.id && role !== 'admin') return { ok: false, message: "You can't remove your own Admin role." }
  const u = await getUser(id)
  if (!u) return { ok: false, message: 'User not found.' }
  const { error } = await supabase.from('app_users').update({ role }).eq('id', id)
  if (error) return { ok: false, message: error.message }
  await logActivity(me, 'Changed role', `${u.name}: ${u.role} → ${role}`)
  return done(`${u.name} is now ${role}.`)
}

export async function setDisabled(id: number, disabled: boolean): Promise<Result> {
  const me = await requireAdmin()
  if (id === me.id) return { ok: false, message: "You can't disable yourself." }
  const u = await getUser(id)
  if (!u) return { ok: false, message: 'User not found.' }
  // Re-enabling someone who never set a password puts them back to "invited".
  const { data: full } = await supabase.from('app_users').select('password_hash').eq('id', id).single()
  const status = disabled ? 'disabled' : full?.password_hash ? 'active' : 'invited'
  const { error } = await supabase.from('app_users').update({ status }).eq('id', id)
  if (error) return { ok: false, message: error.message }
  if (disabled) await deleteUserSessions(id)
  await logActivity(me, disabled ? 'Disabled user' : 'Enabled user', u.name)
  return done(`${u.name} ${disabled ? 'disabled — signed out everywhere' : 'enabled'}.`)
}

export async function deleteUser(id: number): Promise<Result> {
  const me = await requireAdmin()
  if (id === me.id) return { ok: false, message: "You can't delete yourself." }
  const u = await getUser(id)
  if (!u) return { ok: false, message: 'User not found.' }
  const { error } = await supabase.from('app_users').delete().eq('id', id)
  if (error) return { ok: false, message: error.message }
  await logActivity(me, 'Deleted user', `${u.name} (${u.email})`)
  return done(`${u.name} deleted.`)
}

export async function setTelegram(id: number, telegramId: string): Promise<Result> {
  const me = await requireAdmin()
  const tg = telegramId.trim()
  if (tg && !/^\d{4,15}$/.test(tg)) return { ok: false, message: 'A Telegram ID is just numbers (from @userinfobot).' }
  const u = await getUser(id)
  if (!u) return { ok: false, message: 'User not found.' }
  const { error } = await supabase.from('app_users').update({ telegram_id: tg || null }).eq('id', id)
  if (error) return { ok: false, message: error.code === '23505' ? 'That Telegram ID is already linked to someone else.' : error.message }
  await logActivity(me, tg ? 'Linked Telegram' : 'Unlinked Telegram', `${u.name}${tg ? ` → ${tg}` : ''}`)
  return done(tg ? `Telegram linked for ${u.name}.` : `Telegram unlinked for ${u.name}.`)
}

// ---- Teams & task-type defaults --------------------------------------------

export async function addTeam(name: string): Promise<Result> {
  const me = await requireAdmin()
  name = name.trim()
  if (!name) return { ok: false, message: 'Enter a team name.' }
  const { count } = await supabase.from('teams').select('id', { count: 'exact', head: true })
  const { error } = await supabase.from('teams').insert({ name, sort: (count ?? 0) + 1 })
  if (error) return { ok: false, message: error.code === '23505' ? 'That team already exists.' : error.message }
  await logActivity(me, 'Added team', name)
  return done(`Team "${name}" added.`)
}

export async function renameTeam(id: number, name: string): Promise<Result> {
  const me = await requireAdmin()
  name = name.trim()
  if (!name) return { ok: false, message: 'Enter a team name.' }
  const { error } = await supabase.from('teams').update({ name }).eq('id', id)
  if (error) return { ok: false, message: error.code === '23505' ? 'That team already exists.' : error.message }
  await logActivity(me, 'Renamed team', name)
  return done(`Team renamed to "${name}".`)
}

export async function deleteTeam(id: number): Promise<Result> {
  const me = await requireAdmin()
  const { data: t } = await supabase.from('teams').select('name').eq('id', id).maybeSingle()
  await supabase.from('app_users').update({ is_lead: false }).eq('team_id', id)
  const { error } = await supabase.from('teams').delete().eq('id', id)
  if (error) return { ok: false, message: error.message }
  await logActivity(me, 'Deleted team', t?.name ?? String(id))
  return done(`Team deleted. Its members now have no team.`)
}

export async function setUserTeam(id: number, teamId: number | null, isLead: boolean): Promise<Result> {
  const me = await requireAdmin()
  const u = await getUser(id)
  if (!u) return { ok: false, message: 'User not found.' }
  const { error } = await supabase.from('app_users').update({ team_id: teamId, is_lead: teamId ? isLead : false }).eq('id', id)
  if (error) return { ok: false, message: error.message }
  await logActivity(me, 'Set team', `${u.name}: team ${teamId ?? 'none'}${isLead && teamId ? ' (lead)' : ''}`)
  revalidatePath('/', 'layout')
  return done(`${u.name}'s team updated.`)
}

export async function setTypeDays(key: string, days: number): Promise<Result> {
  const me = await requireAdmin()
  if (!Number.isInteger(days) || days < 1 || days > 365) return { ok: false, message: 'Days must be 1–365.' }
  const { error } = await supabase.from('task_types').update({ default_days: days }).eq('key', key)
  if (error) return { ok: false, message: error.message }
  await logActivity(me, 'Changed default timeline', `${key}: ${days} days`)
  return done(`Default timeline updated.`)
}
