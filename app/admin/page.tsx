import { redirect } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { getCurrentUser, listUsers } from '@/lib/auth'
import AdminUsers from './AdminUsers'

export const dynamic = 'force-dynamic'

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

export default async function AdminPage() {
  const me = await getCurrentUser()
  if (!me) redirect('/login')
  if (me.role !== 'admin') redirect('/')

  const users = await listUsers()
  const { data: activity } = await supabase
    .from('user_activity').select('id,user_name,action,detail,created_at')
    .order('created_at', { ascending: false }).limit(50)

  return (
    <div>
      <h1 className="ph">Admin</h1>
      <p className="cap">Invite people, set what they can do, and see who&apos;s been in.</p>

      <AdminUsers
        meId={me.id}
        users={users.map(u => ({ ...u, joined: fmt(u.created_at), lastLogin: fmt(u.last_login_at) }))}
      />

      <h2 className="adm-h2">Login activity</h2>
      <div style={{ overflowX: "auto" }}>
        <table className="tbl">
          <thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead>
          <tbody>
            {(activity ?? []).length === 0 ? (
              <tr><td colSpan={4} className="cap">Nothing yet.</td></tr>
            ) : (activity ?? []).map(a => (
              <tr key={a.id}>
                <td style={{ whiteSpace: 'nowrap' }}>{fmt(a.created_at)}</td>
                <td>{a.user_name}</td>
                <td>{a.action}</td>
                <td>{a.detail ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
