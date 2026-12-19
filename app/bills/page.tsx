import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import { getMe } from '@/lib/team'
import { getBills } from '@/lib/bills'
import { getShotTabs } from '@/lib/shots'
import BillsBoard from './BillsBoard'

export const dynamic = 'force-dynamic'
export const metadata = { title: '555 · SoarHighOS' }

export default async function Page({ searchParams }: { searchParams: Promise<{ b?: string; s?: string }> }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const me = await getMe(user)
  const { b, s } = await searchParams
  const { bills, users } = await getBills(me)
  const shotTabs = await getShotTabs(me)
  return <BillsBoard me={{ id: me.id, name: me.name, role: me.role }} bills={bills} users={users} openId={Number(b) || null} shotTabs={shotTabs} openShotId={Number(s) || null} />
}
