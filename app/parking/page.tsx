import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { getMe, todayMY } from '@/lib/team'
import { getParking } from '@/lib/parking'
import ParkingBoard from './ParkingBoard'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Parking · SoarHighOS' }

export default async function Page({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const me = await getMe(user)
  const today = todayMY()
  // data window: this month + the next two
  const first = today.slice(0, 8) + '01'
  const end = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) + 2, 0)).toISOString().slice(0, 10)
  const { d } = await searchParams
  const initial = d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= first && d <= end ? d : today
  const data = await getParking(first, end)
  return (
    <ParkingBoard
      me={{ id: me.id, role: me.role }} today={today} first={first} last={end} initialDay={initial}
      {...data}
    />
  )
}
