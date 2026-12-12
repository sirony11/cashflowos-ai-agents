'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

// 👉 The desktop sidebar tabs, grouped under micro-cap section labels.
//    Adding a tab? Add ONE line to the right group here, add the SAME tab to
//    BottomNav.tsx (bottom bar or the More sheet, so it shows on phones too),
//    and create app/<name>/page.tsx.
//    See docs/add-a-tab-prompt.md for the copy-paste prompt that does all three.
export const NAV_GROUPS: { label: string; tabs: { href: string; label: string }[] }[] = [
  { label: 'Overview', tabs: [
    { href: '/', label: 'Dashboard' },
  ] },
  { label: 'Money', tabs: [
    { href: '/cash-in', label: 'Cash In' },
    { href: '/cash-out', label: 'Cash Out' },
  ] },
  { label: 'Pipeline', tabs: [
    { href: '/leads', label: 'Leads' },
    { href: '/customers', label: 'Customers' },
  ] },
  { label: 'Work', tabs: [
    { href: '/content', label: 'Content' },
    { href: '/tasks', label: 'Tasks' },
  ] },
  { label: 'Robot', tabs: [
    { href: '/approvals', label: 'Approvals' },
    { href: '/employees', label: 'AI Employees' },
    { href: '/vault', label: 'Vault' },
  ] },
]

// Flat list kept for anything that wants every tab in one array.
export const TABS = NAV_GROUPS.flatMap(g => g.tabs)

// The Account group: Admin only for admins, My profile for everyone.
export function accountTabs(role: string) {
  return [
    ...(role === "admin" ? [{ href: "/admin", label: "Admin" }] : []),
    { href: "/profile", label: "My profile" },
  ]
}

// `pendingCount` is an optional seam: pass it (from a server component that
// already knows the number) to show the clay 🙋 badge on Approvals. We never
// fetch here — a client nav must stay free of its own server round-trips.
export type TeamNav = { team: string; members: { id: number; name: string; overdue: number }[] }[]

export default function Nav({ pendingCount, role = "admin", people = [] }: { pendingCount?: number; role?: string; people?: TeamNav }) {
  const totalLate = people.reduce((n, g) => n + g.members.reduce((m, x) => m + x.overdue, 0), 0)
  const path = usePathname()
  const groups = [...NAV_GROUPS, { label: "Account", tabs: accountTabs(role) }]
  return (
    <nav className="nav">
      {people.length ? (
        <div className="nav-group">
          <p className="nav-label">Team</p>
          <Link href="/team" className={path === "/team" ? "active" : ""}>
            <span>Team overview</span>
            {totalLate ? <span className="nav-badge late" aria-label={`${totalLate} overdue`}>{totalLate}</span> : null}
          </Link>
          {people.map(g => (
            <div key={g.team}>
              {people.length > 1 || g.team ? <p className="nav-team">{g.team || "No team"}</p> : null}
              {g.members.map(m => (
                <Link key={m.id} href={`/team/${m.id}`} className={`nav-person${path === `/team/${m.id}` ? " active" : ""}`}>
                  <span>{m.name}</span>
                  {m.overdue ? <span className="nav-badge late" aria-label={`${m.overdue} overdue`}>{m.overdue}</span> : null}
                </Link>
              ))}
            </div>
          ))}
        </div>
      ) : null}
      {groups.map(group => (
        <div className="nav-group" key={group.label}>
          <p className="nav-label">{group.label}</p>
          {group.tabs.map(t => (
            <Link key={t.href} href={t.href} className={path === t.href ? 'active' : ''}>
              <span>{t.label}</span>
              {t.href === '/approvals' && pendingCount ? (
                <span className="nav-badge" aria-label={`${pendingCount} pending`}>{pendingCount}</span>
              ) : null}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  )
}
