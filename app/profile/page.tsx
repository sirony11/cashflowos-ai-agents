import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import ProfileForm from './ProfileForm'

export const dynamic = 'force-dynamic'

export default async function ProfilePage() {
  const me = await getCurrentUser()
  if (!me) redirect('/login')
  return (
    <div>
      <h1 className="ph">My profile</h1>
      <p className="cap">{me.email} · {me.role}</p>
      <ProfileForm name={me.name} photo={me.photo} />
    </div>
  )
}
