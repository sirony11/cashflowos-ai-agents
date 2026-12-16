'use client'
import { useState, useTransition } from 'react'
import { removePlaceAction, savePlaceAction, votePlaceAction } from './actions'
import type { Place } from '@/lib/food'
import Wheel from './Wheel'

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

// The location bar: a pasted Google Maps link opens as is; anything else is searched on Google Maps.
const MAPS_URL = /https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.[a-z.]+|(www\.)?google\.[a-z.]+\/maps)[^\s]*/i
function mapsLink(p: Place) {
  // a link pasted into Area (places saved before the location bar existed) works too
  const m = (p.maps ?? '').match(MAPS_URL) ?? (p.maps ? null : (p.area ?? '').match(MAPS_URL))
  if (m) return m[0]
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.maps || [p.name, p.area].filter(Boolean).join(' '))
}
const src = (p: Place, n: number) => `/food/photo/${p.id}?n=${n}&v=${p.v}`

export default function FoodBoard({ canAct, places }: { canAct: boolean; places: Place[] }) {
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [q, setQ] = useState('')
  const [wheel, setWheel] = useState(false)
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
      <p className="cap">Lunch spots from the team. A place is removed automatically at its 5th dislike.</p>
      {msg ? <div className={`adm-msg ${msg.ok ? 'ok' : 'bad'}`} onClick={() => setMsg(null)}>{msg.text}</div> : null}
      <div className="food-bar">
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Search name, area or note…" aria-label="Search food places" />
        {canAct ? <button className="btn" onClick={() => setEditing(editing === 'new' ? null : 'new')}>+ Add place</button> : null}
      </div>
      {places.length >= 2 ? <button className="wh-open" onClick={() => setWheel(true)}>🙏 Can&apos;t decide? Jesus, Take the Steering Wheel!</button> : null}
      {wheel ? <Wheel places={shown.length >= 2 ? shown.map(x => ({ id: x.id, name: x.name, link: mapsLink(x) })) : places.map(x => ({ id: x.id, name: x.name, link: mapsLink(x) }))} onClose={() => setWheel(false)} /> : null}
      {editing === 'new' ? <PlaceForm pending={pending} onCancel={() => setEditing(null)} onSave={v => run(() => savePlaceAction(null, v), () => setEditing(null))} /> : null}
      {places.length === 0 ? <p className="cap">No places yet. Add the first one.</p> : shown.length === 0 ? <p className="cap">Nothing matches.</p> : null}
      <div className="food-grid">
        {shown.map(p => editing === p.id ? (
          <PlaceForm key={p.id} place={p} pending={pending} onCancel={() => setEditing(null)} onSave={v => run(() => savePlaceAction(p.id, v), () => setEditing(null))} />
        ) : (
          <article key={p.id} className="food-card">
            {p.photos.length ? (
              <div className="food-strip">{p.photos.map((n, i) => <a key={n} href={src(p, n)} target="_blank" rel="noreferrer"><img src={src(p, n)} alt={`Food at ${p.name}, picture ${i + 1}`} loading="lazy" /></a>)}</div>
            ) : <div className="food-nophoto" aria-hidden="true">🍽️</div>}
            {p.photos.length > 1 ? <span className="food-count">{p.photos.length} pictures · swipe</span> : null}
            <div className="food-body">
              <b>{p.name}</b>
              {p.area && !MAPS_URL.test(p.area) ? <span>📍 {p.area}</span> : null}
              <a className="food-map" href={mapsLink(p)} target="_blank" rel="noopener noreferrer">🗺️ Open in Google Maps</a>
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

function PlaceForm(p: { place?: Place; pending: boolean; onCancel: () => void; onSave: (v: { name: string; area: string; note: string; maps: string; photos: (string | null | undefined)[] }) => void }) {
  const [name, setName] = useState(p.place?.name ?? '')
  const [area, setArea] = useState(MAPS_URL.test(p.place?.area ?? '') ? '' : p.place?.area ?? '')
  const [note, setNote] = useState(p.place?.note ?? '')
  const [maps, setMaps] = useState(p.place?.maps ?? (MAPS_URL.test(p.place?.area ?? '') ? p.place!.area! : ''))
  const [photos, setPhotos] = useState<(string | null | undefined)[]>([undefined, undefined, undefined])
  const [err, setErr] = useState('')
  const put = (i: number, v: string | null) => setPhotos(a => a.map((x, k) => (k === i ? v : x)))
  return (
    <form className="adm-panel food-form" onSubmit={e => { e.preventDefault(); p.onSave({ name, area, note, maps, photos }) }}>
      <label>Name<input value={name} maxLength={60} required onChange={e => setName(e.target.value)} placeholder="e.g. Ah Meng Chicken Rice" /></label>
      <label>Area<input value={area} maxLength={100} onChange={e => setArea(e.target.value)} placeholder="Area or floor" /></label>
      <label>🗺️ Google location<input value={maps} maxLength={500} onChange={e => setMaps(e.target.value)} placeholder="Paste the Google Maps share link, or type the address" /></label>
      <label>Note<input value={note} maxLength={200} onChange={e => setNote(e.target.value)} placeholder="What to try, price…" /></label>
      <span className="food-label">Food pictures (up to 3)</span>
      <div className="food-slots">
        {[0, 1, 2].map(i => {
          const preview = photos[i] === undefined ? (p.place?.photos.includes(i + 1) ? src(p.place, i + 1) : null) : photos[i]
          return preview ? (
            <div key={i} className="food-slot"><img src={preview} alt={`Picture ${i + 1}`} /><button type="button" onClick={() => put(i, null)} aria-label={`Remove picture ${i + 1}`}>✕</button></div>
          ) : (
            <label key={i} className="food-slot add">+ Picture<input type="file" accept="image/*" onChange={async e => {
              const f = e.target.files?.[0]; if (!f) return
              try { put(i, await shrink(f)); setErr('') } catch (x: any) { setErr(x.message) }
            }} /></label>
          )
        })}
      </div>
      {err ? <p className="cap" style={{ color: 'var(--rust)' }}>{err}</p> : null}
      <div className="btnrow">
        <button className="btn" disabled={p.pending || !name.trim()}>Save</button>
        <button type="button" className="btn ghost" onClick={p.onCancel}>Cancel</button>
      </div>
    </form>
  )
}
