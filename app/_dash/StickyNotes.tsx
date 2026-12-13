'use client'
import { useRef, useState } from 'react'
import { addNoteAction, removeNoteAction, saveNoteAction } from './actions'

type Note = { id: number; text: string; color: string }
const COLORS = ['yellow', 'pink', 'green', 'blue']

export default function StickyNotes({ initial }: { initial: Note[] }) {
  const [notes, setNotes] = useState(initial)
  const [msg, setMsg] = useState('')
  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({})

  async function add() {
    const r = await addNoteAction()
    if (r.ok && r.note) setNotes(n => [r.note!, ...n]); else setMsg(r.message)
  }
  function edit(id: number, text: string) {
    setNotes(n => n.map(x => x.id === id ? { ...x, text } : x))
    clearTimeout(timers.current[id])
    timers.current[id] = setTimeout(() => saveNoteAction(id, { text }), 600) // autosave
  }
  async function color(id: number, c: string) {
    setNotes(n => n.map(x => x.id === id ? { ...x, color: c } : x)); await saveNoteAction(id, { color: c })
  }
  async function remove(id: number) {
    setNotes(n => n.filter(x => x.id !== id)); await removeNoteAction(id)
  }

  return (
    <section className="dash-card sticky-wrap">
      <div className="dash-head"><h2>My notes</h2><button className="sticky-add" onClick={add}>+ Note</button></div>
      <p className="cap" style={{ margin: '0 0 10px' }}>Only you can see these. Saves as you type.</p>
      {msg && <p className="cap">{msg}</p>}
      {notes.length === 0 && <p className="cap">No notes yet — tap “+ Note”.</p>}
      <div className="sticky-list">
        {notes.map((n, i) => (
          <div key={n.id} className={`sticky sticky-${n.color}`} style={{ transform: `rotate(${[-1.5, 1, -0.5, 1.5][i % 4]}deg)` }}>
            <textarea value={n.text} placeholder="Write a reminder…" maxLength={500} aria-label="Note text"
              onChange={e => edit(n.id, e.target.value)} />
            <div className="sticky-foot">
              <span className="sticky-dots">
                {COLORS.map(c => <button key={c} aria-label={`${c} note`} className={`sticky-dot sticky-${c}${n.color === c ? ' on' : ''}`} onClick={() => color(n.id, c)} />)}
              </span>
              <button className="sticky-x" aria-label="Remove note" onClick={() => remove(n.id)}>🗑</button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
