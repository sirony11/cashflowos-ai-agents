import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { getMe } from '@/lib/team'
import { getPlaces } from '@/lib/food'
import FoodBoard from './FoodBoard'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Food · SoarHighOS' }

export default async function Page() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const me = await getMe(user)
  return <FoodBoard canAct={me.role !== 'viewer'} places={await getPlaces(me.id)} />
}
