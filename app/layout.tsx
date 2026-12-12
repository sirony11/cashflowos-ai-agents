import './globals.css'
import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import Nav from './_components/Nav'
import BottomNav from './_components/BottomNav'
import ConnStatus from './_components/ConnStatus'
import Avatar from './_components/Avatar'
import { getPendingCount } from '@/lib/records'
import { getCurrentUser } from '@/lib/auth'
import { supabaseConfigured } from '@/lib/supabase'

export const metadata: Metadata = {
  title: 'sironyOS 🤖',
  description: 'Your Money Robot — one AI HQ for the whole business.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'sironyOS', statusBarStyle: 'default' },
}

// theme-color drives the phone status-bar tint when installed to the home screen.
export const viewport: Viewport = {
  themeColor: '#FAF7F2',
  width: 'device-width',
  initialScale: 1,
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // proxy.ts stamps x-gated-path on every page that needs a signed-in user.
  // Login and invite pages don't get it, so they render bare (no sidebar).
  const gated = (await headers()).get('x-gated-path')
  if (!gated) {
    return (
      <html lang="en"><body>{children}</body></html>
    )
  }

  const user = supabaseConfigured ? await getCurrentUser() : null
  if (supabaseConfigured && !user) redirect('/login')
  const role = user?.role ?? 'admin'
  const pending = await getPendingCount()
  return (
    <html lang="en">
      <body>
        <div className="app">
          {/* Desktop sidebar — hidden on phones (BottomNav takes over ≤768px). */}
          <aside className="side">
            <div className="brand"><span className="logo" aria-hidden="true">🤖</span> sironyOS</div>
            <Nav pendingCount={pending} role={role} />
            {user ? (
              <Link href="/profile" className="me-chip">
                <Avatar name={user.name} photo={user.photo} size={30} />
                <span><b>{user.name}</b><br /><small>{user.role}</small></span>
              </Link>
            ) : null}
          </aside>
          <main className="main"><ConnStatus />{children}</main>
        </div>
        {/* Phone bottom bar — hidden on desktop. */}
        <BottomNav role={role} />
      </body>
    </html>
  )
}
