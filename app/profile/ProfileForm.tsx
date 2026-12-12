'use client'
import { useState, useTransition } from 'react'
import Avatar from '@/app/_components/Avatar'
import { changePassword, savePhoto } from './actions'

// Shrink a picked image to a 256px square JPEG in the browser, so the stored
// photo stays small (~20 KB) whatever the phone camera produced.
function toSmallJpeg(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const s = 256
      const c = document.createElement('canvas')
      c.width = s; c.height = s
      const side = Math.min(img.width, img.height)
      c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, s, s)
      URL.revokeObjectURL(img.src)
      resolve(c.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => reject(new Error('Could not read that image.'))
    img.src = URL.createObjectURL(file)
  })
}

export default function ProfileForm({ name, photo }: { name: string; photo: string | null }) {
  const [pic, setPic] = useState(photo)
  const [cur, setCur] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()

  const show = (r: { ok: boolean; message: string }) => setMsg({ ok: r.ok, text: r.message })

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return
    try {
      const small = await toSmallJpeg(f)
      start(async () => { const r = await savePhoto(small); show(r); if (r.ok) setPic(small) })
    } catch (err: any) {
      setMsg({ ok: false, text: err.message })
    }
  }

  async function logout() {
    await fetch('/api/logout', { method: 'POST' })
    window.location.href = '/login'
  }

  return (
    <div style={{ maxWidth: 480 }}>
      {msg ? <div className={`adm-msg ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</div> : null}

      <div className="adm-panel" style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
        <Avatar name={name} photo={pic} size={96} />
        <div>
          <h3 style={{ margin: '0 0 8px' }}>{name}</h3>
          <label className="btn ghost" style={{ display: 'inline-block' }}>
            {pic ? 'Change photo' : 'Upload photo'}
            <input type="file" accept="image/*" hidden onChange={pick} disabled={pending} />
          </label>
          {pic ? (
            <button className="btn ghost" style={{ marginLeft: 8 }} disabled={pending}
              onClick={() => start(async () => { const r = await savePhoto(null); show(r); if (r.ok) setPic(null) })}>
              Remove
            </button>
          ) : null}
        </div>
      </div>

      <form className="adm-panel" onSubmit={e => {
        e.preventDefault()
        if (pw !== pw2) return setMsg({ ok: false, text: "The two new passwords don't match." })
        start(async () => { const r = await changePassword(cur, pw); show(r); if (r.ok) { setCur(''); setPw(''); setPw2('') } })
      }}>
        <h3>Change password</h3>
        <div className="adm-fields" style={{ flexDirection: 'column' }}>
          <input type="password" placeholder="Current password" value={cur} onChange={e => setCur(e.target.value)} autoComplete="current-password" />
          <input type="password" placeholder="New password (8+ characters)" value={pw} onChange={e => setPw(e.target.value)} autoComplete="new-password" />
          <input type="password" placeholder="Repeat new password" value={pw2} onChange={e => setPw2(e.target.value)} autoComplete="new-password" />
        </div>
        <button className="btn" style={{ marginTop: 12 }} disabled={pending || !cur || !pw}>Change password</button>
      </form>

      <button className="btn ghost" onClick={logout}>Sign out</button>
    </div>
  )
}
