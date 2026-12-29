import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import ResearchBoard from './ResearchBoard'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Research · SoarHighOS' }

export default async function Page() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  return <ResearchBoard />
}
