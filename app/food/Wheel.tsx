'use client'
import { useEffect, useRef, useState } from 'react'

// "Jesus, Take the Steering Wheel": can't decide? Tap the figure and the wheel picks a lunch spot.
const COLORS = ['#E4572E', '#F3A712', '#3E9B64', '#3B82C4', '#8B5FBF', '#D9486E', '#1FA39A', '#B7791F']
const LINES = ['Hmm… let me pray about your stomach.', 'Round and round we go…', 'Patience, my child.', 'Calories are forgiven today.']

function Driver({ spinning }: { spinning: boolean }) {
  return (
    <svg viewBox="0 0 120 130" width="120" height="130" aria-hidden="true" className={spinning ? 'wh-driver spin' : 'wh-driver'}>
      <circle cx="60" cy="38" r="34" fill="#FFE28A" opacity=".75" />
      <path d="M32 40c0-22 12-32 28-32s28 10 28 32c0 14-2 24-6 30H38c-4-6-6-16-6-30z" fill="#7A4A24" />
      <ellipse cx="60" cy="42" rx="19" ry="22" fill="#E8B98D" />
      <path d="M42 48c2 18 10 24 18 24s16-6 18-24c-5 7-11 8-18 8s-13-1-18-8z" fill="#7A4A24" />
      <path d="M49 39q4-4 8 0M63 39q4-4 8 0" stroke="#3A2414" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M52 58q8 7 16 0" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M22 130c2-34 16-55 38-55s36 21 38 55z" fill="#FFFDF7" stroke="#D8CFBF" strokeWidth="2" />
      <path d="M45 80l30 50H60L40 86z" fill="#C8453A" />
      <g className="wh-steer">
        <circle cx="60" cy="108" r="19" fill="none" stroke="#211C16" strokeWidth="6" />
        <path d="M41 108h38M60 108v19" stroke="#211C16" strokeWidth="4" />
        <circle cx="60" cy="108" r="5" fill="#211C16" />
      </g>
      <circle cx="39" cy="105" r="7" fill="#E8B98D" /><circle cx="81" cy="105" r="7" fill="#E8B98D" />
    </svg>
  )
}

export default function Wheel({ places, onClose }: { places: { id: number; name: string; link: string }[]; onClose: () => void }) {
  const [angle, setAngle] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [win, setWin] = useState<number | null>(null)
  const [line, setLine] = useState('Tap me and I will drive.')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const n = places.length, slice = 360 / n
  const bg = n === 1 ? COLORS[0] : `conic-gradient(${places.map((_, i) => `${COLORS[(i === n - 1 && i % COLORS.length === 0 ? 1 : i) % COLORS.length]} ${i * slice}deg ${(i + 1) * slice}deg`).join(',')})`

  function spin() {
    if (spinning) return
    const i = Math.floor(Math.random() * n)
    const off = (Math.random() - 0.5) * slice * 0.7            // don't always stop dead-centre
    const target = (360 - ((i + 0.5) * slice + off)) % 360     // bring slice i under the pointer at the top
    setAngle(a => a - (a % 360) + 360 * 6 + target)
    setWin(null); setSpinning(true); setLine(LINES[Math.floor(Math.random() * LINES.length)])
    timer.current = setTimeout(() => { setSpinning(false); setWin(i); setLine('It is written. Go and eat. 🙌') }, 4200)
  }

  return (
    <div className="wh-back" role="dialog" aria-modal="true" aria-label="Spin the lunch wheel" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="wh-box">
        <button className="wh-x" onClick={onClose} aria-label="Close">✕</button>
        <h2>Jesus, Take the Steering Wheel 🚗</h2>
        <div className="wh-stage">
          <span className="wh-pointer" aria-hidden="true">▼</span>
          <div className="wh-wheel" style={{ background: bg, transform: `rotate(${angle}deg)` }}>
            {places.map((p, i) => (
              <span key={p.id} className="wh-label" style={{ transform: `rotate(${(i + 0.5) * slice - 90}deg)` }}>
                <b>{p.name.length > 16 ? p.name.slice(0, 15) + '…' : p.name}</b>
              </span>
            ))}
          </div>
        </div>
        <button className="wh-jesus" onClick={spin} disabled={spinning} aria-label="Tap Jesus to spin the wheel"><Driver spinning={spinning} /></button>
        <p className="wh-line" aria-live="polite">{line}</p>
        {win !== null ? (
          <div className="wh-win">
            <b>🍽️ {places[win].name}</b>
            <a className="btn" href={places[win].link} target="_blank" rel="noopener noreferrer">🗺️ Take me there</a>
          </div>
        ) : null}
      </div>
    </div>
  )
}
