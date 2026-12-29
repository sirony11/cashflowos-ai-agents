'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import CalcIcon from './CalcIcon'

// The desktop sidebar: Team (overview + each team's officers) and Account.
export type TeamNav = { team: string; members: { id: number; name: string; overdue: number }[] }[]

export function accountTabs(role: string) {
  return [
    ...(role === 'admin' ? [{ href: '/admin', label: 'Admin' }] : []),
    { href: '/bills', label: <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><CalcIcon size={16} /> 555</span> },
    { href: '/food', label: '🍜 Food' },
    { href: '/research', label: '📊 Research' },
    { href: '/parking', label: '🅿️ Parking' },
    { href: '/break', label: '☕ Break Room' },
    { href: '/profile', label: 'My profile' },
  ]
}

export default function Nav({ role = 'admin', people = [] }: { role?: string; people?: TeamNav }) {
  const path = usePathname()
  const totalLate = people.reduce((n, g) => n + g.members.reduce((m, x) => m + x.overdue, 0), 0)
  return (
    <nav className="nav">
      <div className="nav-group">
        <p className="nav-label">Team</p>
        <Link href="/" className={path === '/' ? 'active' : ''}>
          <span>Task</span>
          {totalLate ? <span className="nav-badge late" aria-label={`${totalLate} overdue`}>{totalLate}</span> : null}
        </Link>
        {people.map(g => (
          <div key={g.team || 'none'}>
            <p className="nav-team">{g.team || 'No team'}</p>
            {g.members.map(m => (
              <Link key={m.id} href={`/team/${m.id}`} className={`nav-person${path === `/team/${m.id}` ? ' active' : ''}`}>
                <span>{m.name}</span>
                {m.overdue ? <span className="nav-badge late" aria-label={`${m.overdue} overdue`}>{m.overdue}</span> : null}
              </Link>
            ))}
          </div>
        ))}
      </div>
      <div className="nav-group">
        <p className="nav-label">Account</p>
        {accountTabs(role).map(t => (
          <Link key={t.href} href={t.href} className={path === t.href ? 'active' : ''}>
            <span>{t.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  )
}
