'use client'
import { useState, useTransition } from 'react'
import { removePlaceAction, savePlaceAction, votePlaceAction } from './actions'
import type { Place } from '@/lib/food'

// Shrink the picture on the phone before upload (longest side 800px, JPEG).
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file)
    img.onload = () => {
      const k = Math.min(1, 800 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.75))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file is not a picture.')) }
    img.src = url
  })
}

export default function FoodBoard({ canAct, places }: { canAct: boolean; places: Place[] }) {
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [q, setQ] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<{ ok: boolean; message: string }>, then?: () => void) =>
    start(async () => {
      try { const r = await fn(); setMsg(r.message ? { ok: r.ok, text: r.message } : null); if (r.ok) then?.() }
      catch (e: any) { setMsg({ ok: false, text: e?.message || 'Something went wrong.' }) }
    })
  const needle = q.trim().toLowerCase()
  const shown = places.filter(p => !needle || [p.name, p.area ?? '', p.note ?? ''].some(x => x.toLowerCase().includes(needle)))

  return (
    <div>
      <h1 className="ph">🍜 Food</h1>
      <p className="cap">Lunch spots from the team. A place with more than 5 dislikes is removed automatically.</p>
      {msg ? <div className={`adm-msg ${msg.ok ? 'ok' : 'bad'}`} onClick={() => setMsg(null)}>{msg.text}</div> : null}
      <div className="food-bar">
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Search name, area or note…" aria-label="Search food places" />
        {canAct ? <button className="btn" onClick={() => setEditing(editing === 'new' ? null : 'new')}>+ Add place</button> : null}
      </div>
      {editing === 'new' ? <PlaceForm pending={pending} onCancel={() => setEditing(null)} onSave={v => run(() => savePlaceAction(null, v), () => setEditing(null))} /> : null}
      {places.length === 0 ? <p className="cap">No places yet. Add the first one.</p> : shown.length === 0 ? <p className="cap">Nothing matches.</p> : null}
      <div className="food-grid">
        {shown.map(p => editing === p.id ? (
          <PlaceForm key={p.id} place={p} pending={pending} onCancel={() => setEditing(null)} onSave={v => run(() => savePlaceAction(p.id, v), () => setEditing(null))} />
        ) : (
          <article key={p.id} className="food-card">
            {p.photo_v ? <img src={`/food/photo/${p.id}?v=${p.photo_v}`} alt={`Food at ${p.name}`} loading="lazy" /> : <div className="food-nophoto" aria-hidden="true">🍽️</div>}
            <div className="food-body">
              <b>{p.name}</b>
              {p.area ? <span>📍 {p.area}</span> : null}
              {p.note ? <span>📝 {p.note}</span> : null}
              {p.added_by_name ? <span className="cap" style={{ margin: 0 }}>Added by {p.added_by_name}</span> : null}
              <div className="food-act">
                <button className={`food-vote${p.mine === 1 ? ' on' : ''}`} disabled={!canAct || pending} aria-pressed={p.mine === 1} onClick={() => run(() => votePlaceAction(p.id, 1))}>👍 {p.likes}</button>
                <button className={`food-vote down${p.mine === -1 ? ' on' : ''}`} disabled={!canAct || pending} aria-pressed={p.mine === -1} onClick={() => run(() => votePlaceAction(p.id, -1))}>👎 {p.dislikes}</button>
                {canAct ? <>
                  <button className="btn ghost" onClick={() => setEditing(p.id)}>✏️</button>
                  <button className="btn ghost" disabled={pending} onClick={() => { if (confirm(`Remove ${p.name}?`)) run(() => removePlaceAction(p.id)) }}>🗑</button>
                </> : null}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}

function PlaceForm(p: { place?: Place; pending: boolean; onCancel: () => void; onSave: (v: { name: string; area: string; note: string; photo?: string | null }) => void }) {
  const [name, setName] = useState(p.place?.name ?? '')
  const [area, setArea] = useState(p.place?.area ?? '')
  const [note, setNote] = useState(p.place?.note ?? '')
  const [photo, setPhoto] = useState<string | null | undefined>(undefined)
  const [err, setErr] = useState('')
  const preview = photo === undefined ? (p.place?.photo_v ? `/food/photo/${p.place.id}?v=${p.place.photo_v}` : null) : photo
  return (
    <form className="adm-panel food-form" onSubmit={e => { e.preventDefault(); p.onSave({ name, area, note, photo }) }}>
      <label>Name<input value={name} maxLength={60} required onChange={e => setName(e.target.value)} placeholder="e.g. Ah Meng Chicken Rice" /></label>
      <label>Where<input value={area} maxLength={100} onChange={e => setArea(e.target.value)} placeholder="Area, floor or map link" /></label>
      <label>Note<input value={note} maxLength={200} onChange={e => setNote(e.target.value)} placeholder="What to try, price…" /></label>
      <label>Food picture (one)<input type="file" accept="image/*" onChange={async e => {
        const f = e.target.files?.[0]; if (!f) return
        try { setPhoto(await shrink(f)); setErr('') } catch (x: any) { setErr(x.message) }
      }} /></label>
      {preview ? <div className="food-preview"><img src={preview} alt="Preview" /><button type="button" className="btn ghost" onClick={() => setPhoto(null)}>Remove picture</button></div> : null}
      {err ? <p className="cap" style={{ color: 'var(--rust)' }}>{err}</p> : null}
      <div className="btnrow">
        <button className="btn" disabled={p.pending || !name.trim()}>Save</button>
        <button type="button" className="btn ghost" onClick={p.onCancel}>Cancel</button>
      </div>
    </form>
  )
}
