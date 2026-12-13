'use client'
import { useEffect, useRef, useState } from 'react'
import CliffKick from './CliffKick'
import FeedBeast from './FeedBeast'

// Break Room: a 5-minute timer plus three tiny games. Everything stays on the
// device — nothing is saved or shared.
type Tab = 'punch' | 'cliff' | 'feed' | 'dance' | 'breathe'

export default function BreakRoom() {
  const [tab, setTab] = useState<Tab>('punch')
  const [left, setLeft] = useState(300)
  const [running, setRunning] = useState(false)
  useEffect(() => {
    if (!running || left <= 0) return
    const id = setTimeout(() => setLeft(l => l - 1), 1000)
    return () => clearTimeout(id)
  }, [running, left])
  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`

  return (
    <div className="br">
      <div className="br-top">
        <div>
          <h1 className="ph">☕ Break Room</h1>
          <p className="cap" style={{ margin: 0 }}>Five minutes off. Nothing here is saved or seen by anyone.</p>
        </div>
        <div className={`br-timer${left === 0 ? ' end' : ''}`}>
          {left === 0 ? <span>Break over — back to it 💪</span> : <b>{mm}</b>}
          {left === 0
            ? <button className="btn ghost" onClick={() => { setLeft(300); setRunning(false) }}>Reset</button>
            : <button className="btn" onClick={() => setRunning(r => !r)}>{running ? 'Pause' : 'Start 5-min break'}</button>}
        </div>
      </div>
      <div className="adm-tabs" style={{ margin: "14px 0" }}>
        {([['punch', '🥊 Punch bag'], ['cliff', '🦶 Cliff kick'], ['feed', '🦈 Feed the beast'], ['dance', '💃 Dance beat'], ['breathe', '🫧 Breathe']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={`adm-tab${tab === k ? " on" : ""}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'punch' ? <PunchBag /> : tab === 'cliff' ? <CliffKick /> : tab === 'feed' ? <FeedBeast /> : tab === 'dance' ? <DanceBeat /> : <Breathe />}
    </div>
  )
}

/* ---------------- sound ---------------- */
let ctx: AudioContext | null = null
function beep(freq: number, dur = 0.08, type: OscillatorType = 'square', vol = 0.08) {
  try {
    ctx ??= new AudioContext()
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type; o.frequency.value = freq
    g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur)
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur)
  } catch { /* no sound available */ }
}

/* ---------------- 🥊 Punch bag ---------------- */
const WORDS = ['POW!', 'BAM!', 'WHAM!', 'BOOF!', 'KAPOW!', 'THWACK!']
function PunchBag() {
  const [hits, setHits] = useState(0)
  const [label, setLabel] = useState('Deadlines')
  const [pops, setPops] = useState<{ id: number; x: number; y: number; w: string }[]>([])
  const [shake, setShake] = useState(0)
  const last = useRef(0)
  const [combo, setCombo] = useState(0)
  // Photo stays in this browser tab only (never uploaded); cleared when you leave.
  const [photo, setPhoto] = useState<string | null>(null)
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo) }, [photo])
  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f || !f.type.startsWith('image/')) return
    setPhoto(URL.createObjectURL(f)); setHits(0); setCombo(0)
  }

  function punch(e: React.PointerEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const now = Date.now()
    setCombo(c => (now - last.current < 450 ? c + 1 : 1)); last.current = now
    setHits(h => h + 1); setShake(s => s + 1)
    const id = now + Math.random()
    setPops(p => [...p.slice(-6), { id, x: e.clientX - r.left, y: e.clientY - r.top, w: WORDS[Math.floor(Math.random() * WORDS.length)] }])
    setTimeout(() => setPops(p => p.filter(x => x.id !== id)), 700)
    beep(90 + Math.random() * 40, 0.12, 'sawtooth', 0.12)
  }
  const dizzy = hits >= 30, ouch = hits >= 10
  return (
    <section className="dash-card br-punch">
      <div className="dash-head">
        <h2>Punch the {label || 'stress'} away</h2>
        <span className="cap">Hits: <b>{hits}</b>{combo > 2 ? <> · combo ×{combo} 🔥</> : null}</span>
      </div>
      <label className="cap">What&apos;s stressing you? (stays on your screen only)
        <input className="tt-select" style={{ display: 'block', marginTop: 4 }} maxLength={24} value={label} onChange={e => setLabel(e.target.value)} placeholder="e.g. Credit queries" />
      </label>
      <div className="punch-photo">
        <label className="btn ghost" style={{ cursor: 'pointer' }}>
          📷 {photo ? 'Change photo' : 'Use a photo'}
          <input type="file" accept="image/*" onChange={pick} style={{ display: 'none' }} />
        </label>
        {photo ? <button className="btn ghost" onClick={() => setPhoto(null)}>Remove photo</button> : null}
        <span className="cap" style={{ margin: 0 }}>The photo never leaves your device — it isn't uploaded or saved, and it's gone when you leave this page.</span>
      </div>
      <div className="bag-zone glove-cursor" onPointerDown={punch}>
        <div key={shake} className="bag">
          <div className="bag-rope" />
          <svg viewBox="0 0 200 260" className="bag-svg" aria-label="Punch bag">
            <rect x="30" y="10" width="140" height="240" rx="60" fill="#D9614E" />
            <rect x="30" y="10" width="140" height="240" rx="60" fill="url(#shine)" />
            <defs><linearGradient id="shine" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity=".25" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>
            {photo ? <>
              <defs><clipPath id="faceClip"><circle cx="100" cy="118" r="62" /></clipPath></defs>
              <image href={photo} x="38" y="56" width="124" height="124" preserveAspectRatio="xMidYMid slice" clipPath="url(#faceClip)"
                style={{ filter: dizzy ? 'grayscale(.6) blur(.6px)' : ouch ? 'saturate(1.4) hue-rotate(-12deg)' : 'none' }} />
              <circle cx="100" cy="118" r="62" fill="none" stroke="#fff" strokeWidth="4" />
              {ouch ? <><circle cx="74" cy="140" r="12" fill="#c0392b" opacity=".45" /><circle cx="128" cy="96" r="10" fill="#8e44ad" opacity=".4" /></> : null}
              {dizzy ? <text x="100" y="70" fontSize="30" textAnchor="middle">💫💫</text> : null}
            </> : dizzy ? <><text x="70" y="105" fontSize="34" textAnchor="middle">💫</text><text x="130" y="105" fontSize="34" textAnchor="middle">💫</text></>
              : ouch ? <><path d="M58 90 l24 14 M58 104 l24 -14" stroke="#2b1a14" strokeWidth="6" strokeLinecap="round" /><path d="M118 90 l24 14 M118 104 l24 -14" stroke="#2b1a14" strokeWidth="6" strokeLinecap="round" /></>
                : <><path d="M55 82 l30 10" stroke="#2b1a14" strokeWidth="6" strokeLinecap="round" /><path d="M145 82 l-30 10" stroke="#2b1a14" strokeWidth="6" strokeLinecap="round" /><circle cx="72" cy="104" r="9" fill="#2b1a14" /><circle cx="128" cy="104" r="9" fill="#2b1a14" /></>}
            {photo ? null : ouch ? <ellipse cx="100" cy="150" rx="22" ry="16" fill="#2b1a14" /> : <path d="M70 158 q30 -22 60 0" stroke="#2b1a14" strokeWidth="6" fill="none" strokeLinecap="round" />}
            <text x="100" y="215" fontSize="18" fontWeight="700" fill="#fff" textAnchor="middle">{(label || 'STRESS').toUpperCase().slice(0, 14)}</text>
          </svg>
        </div>
        {pops.map(p => <span key={p.id}><span className="glove-pop" style={{ left: p.x, top: p.y }}>🥊</span><span className="pow" style={{ left: p.x, top: p.y }}>{p.w}</span></span>)}
      </div>
      <p className="cap" style={{ textAlign: 'center' }}>{hits === 0 ? 'Tap or click the bag. Hard.' : hits < 10 ? 'Keep going…' : hits < 30 ? 'It\'s feeling it 😵' : 'Knocked out! Feel better? 😌'}</p>
      {hits > 0 ? <div style={{ textAlign: 'center' }}><button className="btn ghost" onClick={() => { setHits(0); setCombo(0) }}>New bag</button></div> : null}
    </section>
  )
}

/* ---------------- 💃 Dance beat ---------------- */
const LANES = [{ k: 'ArrowLeft', s: '←', c: '#7C6FE0', f: 262 }, { k: 'ArrowDown', s: '↓', c: '#4FA3A5', f: 330 }, { k: 'ArrowUp', s: '↑', c: '#E0B04F', f: 392 }, { k: 'ArrowRight', s: '→', c: '#E58C7A', f: 523 }]
const ROUND = 45, SPEED = 1.1 /* % of height per 30ms tick */, HIT_Y = 86
type Note = { id: number; lane: number; y: number; done?: boolean }

function DanceBeat() {
  const [notes, setNotes] = useState<Note[]>([])
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [best, setBest] = useState(0)
  const [msg, setMsg] = useState('')
  const [left, setLeft] = useState(0)
  const [flash, setFlash] = useState(-1)
  const notesRef = useRef<Note[]>([])
  const playing = left > 0

  useEffect(() => {
    if (!playing) return
    let frame = 0, nextId = 1
    const loop = setInterval(() => {
      frame++
      const cur = notesRef.current
      if (cur.some(x => !x.done && x.y > 100)) { setCombo(0); setMsg('Miss') }
      let next = cur.filter(x => x.y <= 100 && !(x.done && x.y > HIT_Y + 8)).map(x => ({ ...x, y: x.y + SPEED }))
      if (frame % 20 === 0) {
        next = [...next, { id: nextId++, lane: Math.floor(Math.random() * 4), y: -6 }]
        if (frame % 40 === 0) beep(70, 0.06, 'sine', 0.15) // kick drum
      }
      notesRef.current = next
      setNotes(next)
    }, 30)
    const t = setInterval(() => setLeft(l => l - 1), 1000)
    return () => { clearInterval(loop); clearInterval(t) }
  }, [playing])

  useEffect(() => { if (left === 0 && score) setBest(b => Math.max(b, score)) }, [left, score])

  function hit(lane: number) {
    if (!playing) return
    setFlash(lane); setTimeout(() => setFlash(-1), 120)
    const cand = notesRef.current.filter(n => n.lane === lane && !n.done).sort((a, b) => Math.abs(a.y - HIT_Y) - Math.abs(b.y - HIT_Y))[0]
    const d = cand ? Math.abs(cand.y - HIT_Y) : 99
    if (d <= 9) {
      const perfect = d <= 4
      notesRef.current = notesRef.current.map(x => x.id === cand!.id ? { ...x, done: true } : x); setNotes(notesRef.current)
      setCombo(c => c + 1); setScore(s => s + (perfect ? 100 : 50) + combo * 5)
      setMsg(perfect ? 'Perfect! ✨' : 'Good!'); beep(LANES[lane].f, 0.15, 'triangle', 0.12)
    } else { setCombo(0); setMsg('Oops'); beep(110, 0.05, 'square', 0.04) }
  }
  useEffect(() => {
    const on = (e: KeyboardEvent) => { const i = LANES.findIndex(l => l.k === e.key); if (i >= 0) { e.preventDefault(); hit(i) } }
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on)
  })

  return (
    <section className="dash-card">
      <div className="dash-head">
        <h2>Dance beat</h2>
        <span className="cap">Score <b>{score}</b> · combo {combo}{best ? ` · best ${best}` : ''}{playing ? ` · ${left}s` : ''}</span>
      </div>
      <p className="cap" style={{ marginTop: 0 }}>Hit the arrow as it reaches the line — keyboard arrows, or tap the pads.</p>
      <div className="dz">
        {LANES.map((l, i) => (
          <div key={i} className="dz-lane">
            {notes.filter(n => n.lane === i).map(n => (
              <span key={n.id} className={`dz-note${n.done ? ' hit' : ''}`} style={{ top: `${n.y}%`, background: l.c }}>{l.s}</span>
            ))}
          </div>
        ))}
        <div className="dz-line" style={{ top: `${HIT_Y + 3}%` }} />
        {msg && playing ? <div key={score + msg} className="dz-msg">{msg}</div> : null}
        {!playing ? (
          <div className="dz-over">
            {score ? <p><b>{score}</b> points{score >= best ? ' — new best! 🏆' : ''}</p> : <p>45-second round</p>}
            <button className="btn" onClick={() => { notesRef.current = []; setNotes([]); setScore(0); setCombo(0); setMsg(''); setLeft(ROUND) }}>{score ? 'Play again' : 'Start'}</button>
          </div>
        ) : null}
      </div>
      <div className="dz-pads">
        {LANES.map((l, i) => (
          <button key={i} className={`dz-pad${flash === i ? ' on' : ''}`} style={{ borderColor: l.c, color: l.c }} onPointerDown={e => { e.preventDefault(); hit(i) }}>{l.s}</button>
        ))}
      </div>
    </section>
  )
}

/* ---------------- 🫧 Breathe ---------------- */
const PHASES = [{ t: 'Breathe in', s: 1.35 }, { t: 'Hold', s: 1.35 }, { t: 'Breathe out', s: 0.8 }, { t: 'Hold', s: 0.8 }]
function Breathe() {
  const [on, setOn] = useState(false)
  const [i, setI] = useState(0)
  const [n, setN] = useState(4)
  const [rounds, setRounds] = useState(0)
  useEffect(() => {
    if (!on) return
    const id = setTimeout(() => {
      if (n > 1) setN(n - 1)
      else { setN(4); setI(x => { if (x === 3) setRounds(r => r + 1); return (x + 1) % 4 }) }
    }, 1000)
    return () => clearTimeout(id)
  }, [on, n])
  const p = PHASES[i]
  return (
    <section className="dash-card" style={{ textAlign: 'center' }}>
      <div className="dash-head"><h2>Box breathing · 4-4-4-4</h2><span className="cap">Rounds: {rounds}</span></div>
      <div className="breath-wrap">
        <div className="breath" style={{ transform: `scale(${on ? p.s : 1})`, transitionDuration: on && (i === 0 || i === 2) ? '4s' : '0.3s' }}>
          <div><b>{on ? p.t : 'Ready?'}</b>{on ? <span>{n}</span> : null}</div>
        </div>
      </div>
      <button className="btn" onClick={() => { setOn(o => !o); setI(0); setN(4) }}>{on ? 'Stop' : 'Start breathing'}</button>
      <p className="cap">Four rounds takes about a minute. Shoulders down, jaw loose.</p>
    </section>
  )
}
