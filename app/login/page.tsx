'use client'
import { useEffect, useState } from 'react'

// Sign-in screen. Until the first Admin exists it shows a one-time "Create the
// Admin account" form instead (needs the old app passcode as proof of ownership).
// Excluded from the gate in proxy.ts.
const REASONS: Record<string, string> = {
  wrong_login: "Email or password didn't match. Try again.",
  disabled: 'This account is disabled. Ask your admin.',
  wrong_passcode: "That app passcode didn't match.",
  already_setup: 'The Admin account already exists — just sign in.',
  missing: 'Please fill in every field.',
  not_configured: "The database isn't connected yet.",
}

export default function Login() {
  const [mode, setMode] = useState<'loading' | 'login' | 'setup'>('loading')
  const [f, setF] = useState({ name: '', email: '', password: '', password2: '', passcode: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  useEffect(() => {
    fetch('/api/login').then(r => r.json()).then(b => setMode(b.needsSetup ? 'setup' : 'login')).catch(() => setMode('login'))
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (mode === 'setup' && f.password !== f.password2) return setError("The two passwords don't match.")
    setBusy(true)
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'setup' ? { setup: true, ...f } : { email: f.email, password: f.password }),
      })
      const body = await res.json().catch(() => ({}))
      if (res.ok && body.ok) { window.location.href = '/'; return }
      if (body.reason === 'already_setup') setMode('login')
      setError(body.message || REASONS[body.reason] || 'Something went wrong. Try again.')
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  if (mode === 'loading') return <div className="login-wrap" />
  const setup = mode === 'setup'
  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="brand" style={{ marginBottom: 8 }}>
          <img className="logo-img" src="/logo.png" alt="" aria-hidden="true" /> SoarHighOS
        </div>
        <h1 className="ph" style={{ fontSize: 18 }}>{setup ? 'Create the Admin account' : 'Sign in'}</h1>
        <p className="cap" style={{ margin: '4px 0 16px' }}>
          {setup
            ? 'One-time setup. Enter the current app passcode to prove it’s you, then choose your own login. After this the passcode stops working.'
            : 'Use the email and password from your invite.'}
        </p>
        {setup ? <input className="login-input" placeholder="Your name" value={f.name} onChange={set('name')} autoComplete="name" /> : null}
        <input className="login-input" type="email" placeholder="Email" value={f.email} onChange={set('email')} autoComplete="email" autoFocus />
        <input className="login-input" type="password" placeholder={setup ? 'New password (8+ characters)' : 'Password'} value={f.password} onChange={set('password')} autoComplete={setup ? 'new-password' : 'current-password'} />
        {setup ? (
          <>
            <input className="login-input" type="password" placeholder="Repeat new password" value={f.password2} onChange={set('password2')} autoComplete="new-password" />
            <input className="login-input" type="password" placeholder="Current app passcode" value={f.passcode} onChange={set('passcode')} autoComplete="off" />
          </>
        ) : null}
        {error ? <p className="login-error">{error}</p> : null}
        <button className="btn" type="submit" disabled={busy} style={{ width: '100%', marginTop: 12 }}>
          {busy ? 'Checking…' : setup ? 'Create Admin account' : 'Sign in'}
        </button>
        {!setup ? <p className="cap" style={{ margin: '12px 0 0', fontSize: 12 }}>Forgot your password? Ask your admin for a reset link.</p> : null}
      </form>
    </div>
  )
}
