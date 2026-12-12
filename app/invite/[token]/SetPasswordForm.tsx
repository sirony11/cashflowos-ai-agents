'use client'
import { useState } from 'react'

export default function SetPasswordForm({ token }: { token: string }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (pw !== pw2) return setError("The two passwords don't match.")
    setBusy(true)
    try {
      const res = await fetch('/api/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password: pw }),
      })
      const body = await res.json().catch(() => ({}))
      if (res.ok && body.ok) { window.location.href = '/'; return }
      setError(body.message || 'Something went wrong. Try again.')
    } catch {
      setError('Could not reach the server. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <input className="login-input" type="password" placeholder="New password (8+ characters)" value={pw} onChange={e => setPw(e.target.value)} autoComplete="new-password" autoFocus />
      <input className="login-input" type="password" placeholder="Repeat new password" value={pw2} onChange={e => setPw2(e.target.value)} autoComplete="new-password" />
      {error ? <p className="login-error">{error}</p> : null}
      <button className="btn" type="submit" disabled={busy || !pw} style={{ width: '100%', marginTop: 12 }}>
        {busy ? 'Saving…' : 'Set password & sign in'}
      </button>
    </form>
  )
}
