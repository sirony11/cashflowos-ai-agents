'use client'
import { useState, useTransition } from 'react'
import Avatar from '@/app/_components/Avatar'
import { deleteUser, inviteUser, resetLink, setDisabled, setRole, setTelegram, setUserTeam } from './actions'
import type { AppUser, Role } from '@/lib/auth'

type Row = AppUser & { joined: string; lastLogin: string; team_id: number | null; is_lead: boolean }
type TeamOpt = { id: number; name: string }
type Result = { ok: boolean; message: string; token?: string }

const NEW_DAYS = 7
const ROLE_HELP: Record<Role, string> = {
  admin: 'Everything, incl. Admin tab and Approve',
  staff: 'All tabs; bot can add tasks & file receipts; no approving',
  viewer: 'Look only; bot answers questions only',
}

export default function AdminUsers({ users, meId, teams }: { users: Row[]; meId: number; teams: TeamOpt[] }) {
  const [filter, setFilter] = useState<'all' | Role>('all')
  const [open, setOpen] = useState<number | null>(null)
  const [inviting, setInviting] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [link, setLink] = useState<{ name: string; url: string } | null>(null)
  const [pending, start] = useTransition()

  const newCount = users.filter(u => isNew(u.created_at)).length
  const shown = filter === 'all' ? users : users.filter(u => u.role === filter)
  const selected = users.find(u => u.id === open) ?? null

  const run = (fn: () => Promise<Result>, name?: string) =>
    start(async () => {
      try {
        const r = await fn()
        setMsg({ ok: r.ok, text: r.message })
        if (r.ok && r.token) setLink({ name: name ?? 'them', url: `${location.origin}/invite/${r.token}` })
      } catch (e: any) {
        setMsg({ ok: false, text: e?.message || 'Something went wrong.' })
      }
    })

  return (
    <div>
      <div className="adm-tabs">
        {(['all', 'admin', 'staff', 'viewer'] as const).map(t => (
          <button key={t} className={`adm-tab${filter === t ? ' on' : ''}`} onClick={() => setFilter(t)}>
            {t === 'all' ? `All users (${users.length})` : `${t[0].toUpperCase()}${t.slice(1)}s (${users.filter(u => u.role === t).length})`}
          </button>
        ))}
        <button className="btn" style={{ marginLeft: 'auto' }} onClick={() => { setInviting(v => !v); setLink(null) }}>
          + Invite user
        </button>
      </div>

      {newCount > 0 ? <div className="adm-banner">{newCount} new member{newCount > 1 ? 's' : ''} this week</div> : null}
      {msg ? <div className={`adm-msg ${msg.ok ? 'ok' : 'bad'}`} onClick={() => setMsg(null)}>{msg.text}</div> : null}

      {link ? (
        <div className="adm-link">
          <p><b>Send this link to {link.name}</b> on WhatsApp or Telegram. It works once and expires in 7 days.</p>
          <div className="adm-linkrow">
            <input readOnly value={link.url} onFocus={e => e.target.select()} />
            <button className="btn" onClick={() => { navigator.clipboard?.writeText(link.url); setMsg({ ok: true, text: 'Link copied.' }) }}>Copy link</button>
          </div>
        </div>
      ) : null}

      {inviting ? <InviteForm teams={teams} pending={pending} onSubmit={(n, e, r, t, l) => { run(() => inviteUser(n, e, r, t, l), n); setInviting(false) }} /> : null}

      <div className="adm-grid">
        {shown.map(u => (
          <button key={u.id} className={`adm-card${u.status === 'disabled' ? ' off' : ''}${open === u.id ? ' sel' : ''}`} onClick={() => setOpen(open === u.id ? null : u.id)}>
            {isNew(u.created_at) ? <span className="adm-new">New</span> : null}
            <Avatar name={u.name} photo={u.photo} size={88} />
            <span className="adm-name">{u.name}</span>
            <span className={`adm-role r-${u.role}`}>{u.role}</span>
            <span className="adm-date">{teams.find(t => t.id === u.team_id)?.name ?? 'No team'}{u.is_lead ? ' · Lead' : ''}</span>
            <span className="adm-date">🕒 {u.joined.split(',')[0]}</span>
            {u.status !== 'active' ? <span className="adm-status">{u.status === 'invited' ? 'Invite pending' : 'Disabled'}</span> : null}
          </button>
        ))}
        {shown.length === 0 ? <p className="cap">No users here yet.</p> : null}
      </div>

      {selected ? (
        <UserPanel
          key={selected.id}
          u={selected}
          isMe={selected.id === meId}
          pending={pending}
          onRole={r => run(() => setRole(selected.id, r))}
          onLink={() => run(() => resetLink(selected.id), selected.name)}
          onDisable={d => run(() => setDisabled(selected.id, d))}
          onDelete={() => { if (confirm(`Delete ${selected.name}? This can't be undone.`)) { run(() => deleteUser(selected.id)); setOpen(null) } }}
          onTelegram={tg => run(() => setTelegram(selected.id, tg))}
          teams={teams}
          onTeam={(teamId, lead) => run(() => setUserTeam(selected.id, teamId, lead))}
        />
      ) : null}
    </div>
  )
}

function isNew(iso: string) {
  return Date.now() - new Date(iso).getTime() < NEW_DAYS * 864e5
}

function InviteForm({ pending, onSubmit, teams }: { pending: boolean; teams: TeamOpt[]; onSubmit: (name: string, email: string, role: Role, teamId: number | null, lead: boolean) => void }) {
  const [team, setTeam] = useState('')
  const [lead, setLead] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setR] = useState<Role>('staff')
  return (
    <form className="adm-panel" onSubmit={e => { e.preventDefault(); onSubmit(name, email, role, team ? Number(team) : null, lead) }}>
      <h3>Invite a new user</h3>
      <div className="adm-fields">
        <input placeholder="Name" value={name} onChange={e => setName(e.target.value)} autoFocus />
        <input type="email" placeholder="Email (their login)" value={email} onChange={e => setEmail(e.target.value)} />
        <select value={role} onChange={e => setR(e.target.value as Role)}>
          <option value="admin">Admin</option>
          <option value="staff">Staff</option>
          <option value="viewer">Viewer</option>
        </select>
        <select value={team} onChange={e => setTeam(e.target.value)}>
          <option value="">No team</option>
          {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <span style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 14 }}>
          <input type="checkbox" checked={lead} disabled={!team} onChange={e => setLead(e.target.checked)} /> Team lead
        </span>
      </div>
      <p className="cap" style={{ margin: '6px 0 12px' }}>{ROLE_HELP[role]}</p>
      <button className="btn" disabled={pending || !name || !email}>Create invite link</button>
    </form>
  )
}

function UserPanel(p: {
  u: Row; isMe: boolean; pending: boolean
  teams: TeamOpt[]; onTeam: (teamId: number | null, lead: boolean) => void
  onRole: (r: Role) => void; onLink: () => void; onDisable: (d: boolean) => void; onDelete: () => void; onTelegram: (tg: string) => void
}) {
  const { u, isMe, pending } = p
  const [tg, setTg] = useState(u.telegram_id ?? '')
  const [team, setTeam] = useState(u.team_id ? String(u.team_id) : '')
  const [lead, setLead] = useState(u.is_lead)
  return (
    <div className="adm-panel">
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 12 }}>
        <Avatar name={u.name} photo={u.photo} size={56} />
        <div>
          <h3 style={{ margin: 0 }}>{u.name}{isMe ? ' (you)' : ''}</h3>
          <p className="cap" style={{ margin: 0 }}>{u.email} · joined {u.joined} · last login {u.lastLogin}</p>
        </div>
      </div>

      <div className="adm-fields">
        <label>Role
          <select value={u.role} disabled={pending || isMe} onChange={e => p.onRole(e.target.value as Role)}>
            <option value="admin">Admin</option>
            <option value="staff">Staff</option>
            <option value="viewer">Viewer</option>
          </select>
        </label>
        <label>Team
          <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <select value={team} disabled={pending} onChange={e => setTeam(e.target.value)}>
              <option value="">No team</option>
              {p.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <span style={{ display: 'flex', gap: 4, alignItems: 'center', fontWeight: 400 }}>
              <input type="checkbox" checked={lead} disabled={!team} onChange={e => setLead(e.target.checked)} /> Team lead
            </span>
            <button className="btn ghost" disabled={pending || (team === (u.team_id ? String(u.team_id) : '') && lead === u.is_lead)}
              onClick={() => p.onTeam(team ? Number(team) : null, lead)}>Save</button>
          </span>
        </label>
        <label>Telegram ID
          <span style={{ display: 'flex', gap: 6 }}>
            <input value={tg} placeholder="e.g. 123456789" inputMode="numeric" onChange={e => setTg(e.target.value)} />
            <button className="btn ghost" disabled={pending || tg === (u.telegram_id ?? '')} onClick={() => p.onTelegram(tg)}>Save</button>
          </span>
        </label>
      </div>
      <p className="cap" style={{ margin: '6px 0 14px' }}>{ROLE_HELP[u.role]}</p>

      <div className="btnrow" style={{ flexWrap: 'wrap' }}>
        <button className="btn ghost" disabled={pending} onClick={p.onLink}>
          {u.status === 'invited' ? '🔗 New invite link' : '🔑 Reset password link'}
        </button>
        {!isMe ? (
          <>
            <button className="btn ghost" disabled={pending} onClick={() => p.onDisable(u.status !== 'disabled')}>
              {u.status === 'disabled' ? '✅ Enable' : '⛔ Disable'}
            </button>
            <button className="btn danger" disabled={pending} onClick={p.onDelete}>🗑 Delete</button>
          </>
        ) : null}
      </div>
    </div>
  )
}
