'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import CalcIcon from './CalcIcon'

// The phone bottom bar (shown ≤768px): Task, Parking, Food, Break, 555, Research, Admin (admins), Profile.
export default function BottomNav({ role = 'admin', meId }: { role?: string; meId?: number }) {
  const path = usePathname()
  const tabs = [
    { href: '/', label: 'Task', ico: '🏠', active: path === '/' || path === `/team/${meId}` },
    { href: '/parking', label: 'Parking', ico: '🅿️', active: path === '/parking' },
    { href: '/food', label: 'Food', ico: '🍜', active: path === '/food' },
    { href: '/break', label: 'Break', ico: '☕', active: path === '/break' },
    { href: '/bills', label: '555', ico: <CalcIcon />, active: path === '/bills' },
    { href: '/research', label: 'Research', ico: '📊', active: path === '/research' },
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
