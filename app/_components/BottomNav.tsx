'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

// The phone bottom bar (shown ≤768px): Team, My tasks, Admin (admins), Profile.
export default function BottomNav({ role = 'admin', meId }: { role?: string; meId?: number }) {
  const path = usePathname()
  const tabs = [
    { href: '/team', label: 'Team', ico: '👥', active: path === '/' || path === '/team' },
    ...(meId ? [{ href: `/team/${meId}`, label: 'My tasks', ico: '✅', active: path === `/team/${meId}` }] : []),
    ...(role === 'admin' ? [{ href: '/admin', label: 'Admin', ico: '🛡️', active: path === '/admin' }] : []),
    { href: '/profile', label: 'Profile', ico: '👤', active: path === '/profile' },
  ]
  return (
    <nav className="bottomnav">
      {tabs.map(t => (
        <Link key={t.href} href={t.href} className={t.active ? 'active' : ''}>
          <span className="ico" aria-hidden="true">{t.ico}</span>
          {t.label}
        </Link>
      ))}
    </nav>
  )
}
