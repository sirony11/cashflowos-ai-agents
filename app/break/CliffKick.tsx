'use client'
import { useEffect, useRef, useState } from 'react'

// Cliff Kick: stop the power bar, run up, boot a stick figure off a cliff.
// The name stays on this screen only — nothing is saved or shared.
const BEFORE = ['Wait — about that credit paper…', 'Can we discuss this offline?', 'I\'ll fix the cashflow, I promise!', 'Is this about the 5pm email?', 'Let\'s circle back on this!', 'I was just leaving anyway…', 'Per my last email—']
const FLYING = ['AAAAAAHHH!', 'NOT LIKE THIS!', 'WORTH IT!', 'I REGRET NOTHING!', 'TELL MY MOM—', 'WHEEEE!']
type Phase = 'ready' | 'run' | 'fly' | 'done'
type Ending = { emoji: string; text: string }

function sfx(kind: 'kick' | 'splash' | 'boing' | 'whistle') {
  try {
    const ctx = new AudioContext(), o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime
    o.connect(g).connect(ctx.destination)
    if (kind === 'kick') { o.type = 'square'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15) }
    if (kind === 'whistle') { o.type = 'sine'; o.frequency.setValueAtTime(1400, t); o.frequency.exponentialRampToValueAtTime(300, t + 1.2) }
    if (kind === 'boing') { o.type = 'triangle'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(600, t + 0.3) }
    if (kind === 'splash') { o.type = 'sawtooth'; o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.4) }
    const dur = kind === 'whistle' ? 1.2 : 0.4
    g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.start(); o.stop(t + dur)
  } catch { /* no sound */ }
}

function Stick({ x, y, rot = 0, kick = 0, flail = 0, name, color = '#211C16', hurt = false }: {
  x: number; y: number; rot?: number; kick?: number; flail?: number; name?: string; color?: string; hurt?: boolean
}) {
  const arm = Math.sin(flail) * 30
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      {name ? <text y={-62} textAnchor="middle" fontSize="13" fontWeight="800" fill="#7C6FE0" transform={`rotate(${-rot})`}>{name}</text> : null}
      <circle cy={-42} r={10} fill="#fff" stroke={color} strokeWidth={3} />
      {hurt ? <><path d="M-5 -45 l4 4 M-1 -45 l-4 4 M2 -45 l4 4 M6 -45 l-4 4" stroke={color} strokeWidth={1.5} /><circle cx={0} cy={-37} r={2.5} fill={color} /></>
        : <><circle cx={-3} cy={-44} r={1.6} fill={color} /><circle cx={4} cy={-44} r={1.6} fill={color} /><path d="M-3 -38 q3.5 2 7 0" stroke={color} strokeWidth={1.5} fill="none" /></>}
      <line y1={-32} y2={-5} stroke={color} strokeWidth={3} strokeLinecap="round" />
      <line y1={-25} x2={-14} y2={-12 - arm} stroke={color} strokeWidth={3} strokeLinecap="round" />
      <line y1={-25} x2={14} y2={-12 + arm} stroke={color} strokeWidth={3} strokeLinecap="round" />
      <line y1={-5} x2={-9} y2={14 + (flail ? arm / 2 : 0)} stroke={color} strokeWidth={3} strokeLinecap="round" />
      <line y1={-5} x2={kick ? 22 : 9} y2={kick ? -6 : 14} stroke={color} strokeWidth={3} strokeLinecap="round" />
    </g>
  )
}

const EDGE = 262, GROUND = 200, SEA = 292

export default function CliffKick() {
  const [name, setName] = useState('')
  const [phase, setPhase] = useState<Phase>('ready')
  const [power, setPower] = useState(0)
  const [kx, setKx] = useState(70)                       // kicker x
  const [v, setV] = useState({ x: 238, y: GROUND, rot: 0, t: 0 }) // victim
  const [line, setLine] = useState(BEFORE[0])
  const [ending, setEnding] = useState<Ending | null>(null)
  const [dist, setDist] = useState(0)
  const [best, setBest] = useState(0)
  const [count, setCount] = useState(0)
  const [extra, setExtra] = useState<'chute' | 'eagle' | 'boing' | null>(null)
  const dir = useRef(1)
  const who = name.trim() || 'Someone'

  // power bar sweeps while ready
  useEffect(() => {
    if (phase !== 'ready') return
    const id = setInterval(() => setPower(p => { let n = p + dir.current * 3.2; if (n >= 100 || n <= 0) { dir.current *= -1; n = Math.max(0, Math.min(100, n)) } return n }), 25)
    return () => clearInterval(id)
  }, [phase])

  function kick() {
    if (phase !== 'ready') return
    setPhase('run'); setLine(BEFORE[Math.floor(Math.random() * BEFORE.length)])
    let x = 70
    const id = setInterval(() => {
      x += 9; setKx(x)
      if (x >= 214) { clearInterval(id); launch() }
    }, 25)
  }

  function launch() {
    sfx('kick'); sfx('whistle')
    const p = power / 100
    const r = Math.random()
    const mode = p > 0.75 && r < 0.25 ? 'chute' : r > 0.9 ? 'eagle' : p < 0.25 && r < 0.5 ? 'boing' : null
    setExtra(mode); setPhase('fly'); setLine(FLYING[Math.floor(Math.random() * FLYING.length)])
    let x = 238, y = GROUND, vx = 3 + p * 7, vy = -(4 + p * 6), rot = 0, t = 0
    const id = setInterval(() => {
      t++
      if (mode === 'eagle' && t > 25) { x += 4; y -= 3.5 } // carried away
      else if (mode === 'chute' && t > 30) { x += 2.2; y += 0.9; rot = rot * 0.9 }
      else { x += vx; y += vy; vy += 0.35; rot += 11 + p * 10 }
      if (mode === 'boing' && y >= SEA - 18 && t > 10) { // trampoline sends them straight back
        sfx('boing'); vy = -12; vx = -3.4
      }
      setV({ x, y, rot, t })
      const landed = y >= SEA - 6 && mode !== 'eagle' && !(mode === 'boing' && vx < 0)
      const back = mode === 'boing' && vx < 0 && y >= GROUND && x < EDGE
      const gone = mode === 'eagle' && y < -60
      if (landed || back || gone || t > 400) {
        clearInterval(id)
        const d = Math.max(0, Math.round((x - EDGE) / 6))
        if (landed) sfx('splash')
        setDist(back || gone ? 0 : d); if (!back && !gone) setBest(b => Math.max(b, d)); setCount(c => c + 1)
        setEnding(
          back ? { emoji: '🤸', text: `BOING! ${who} hit the trampoline and landed right back. Awkward.` }
            : gone ? { emoji: '🦅', text: `An eagle took ${who}. Out of office: indefinitely.` }
              : mode === 'chute' ? { emoji: '🪂', text: `${who} had a parachute. Of course they did. ${d} m.` }
                : d > 45 ? { emoji: '🌊', text: `${who} flew ${d} m and made a SPLASH. Seagulls rated it 10/10.` }
                  : d > 20 ? { emoji: '💦', text: `${d} m! ${who} is now enjoying a refreshing swim.` }
                    : { emoji: '🐟', text: `A gentle ${d} m flop. A fish said "really?"` },
        )
        setPhase('done')
      }
    }, 25)
  }

  function again() {
    setPhase('ready'); setKx(70); setV({ x: 238, y: GROUND, rot: 0, t: 0 }); setEnding(null); setExtra(null)
    setLine(BEFORE[Math.floor(Math.random() * BEFORE.length)])
  }

  const bubbleX = Math.min(Math.max(v.x, 120), 470), bubbleY = Math.max(v.y - 92, 14)
  return (
    <section className="dash-card">
      <div className="dash-head">
        <h2>Cliff kick</h2>
        <span className="cap">Kicked off: <b>{count}</b>{best ? ` · best ${best} m` : ''}</span>
      </div>
      <label className="cap">Who&apos;s going over the edge? (stays on your screen only)
        <input className="tt-select" style={{ display: 'block', marginTop: 4 }} maxLength={18} value={name} disabled={phase !== 'ready'}
          onChange={e => setName(e.target.value)} placeholder="Type a name" />
      </label>
      <div className="ck-stage" onPointerDown={phase === 'ready' ? kick : undefined}>
        <svg viewBox="0 0 600 320" className="ck-svg">
          <defs>
            <linearGradient id="ckSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#BFE3FF" /><stop offset="1" stopColor="#FFF1D6" /></linearGradient>
          </defs>
          <rect width="600" height="320" fill="url(#ckSky)" />
          <circle cx="520" cy="55" r="26" fill="#FFD66B" />
          <g fill="#fff" opacity=".9"><ellipse cx="380" cy="60" rx="34" ry="12" /><ellipse cx="405" cy="52" rx="24" ry="12" /></g>
          <rect y={SEA} width="600" height={320 - SEA} fill="#4FA3A5" />
          <path d={`M0 ${SEA + 4} q15 -6 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0`} stroke="#E6F7F7" strokeWidth="3" fill="none" />
          <path d={`M0 ${GROUND} H${EDGE} L${EDGE - 6} ${GROUND + 30} L${EDGE + 4} ${GROUND + 55} L${EDGE - 10} ${SEA} H0 Z`} fill="#8C6A4A" />
          <rect y={GROUND - 6} width={EDGE} height="8" fill="#5BB98B" />
          <text x="40" y={GROUND - 14} fontSize="22">🌴</text>
          <g transform={`translate(${EDGE - 70} ${GROUND - 4})`}><rect x="-1" y="-26" width="3" height="26" fill="#6b5a48" /><rect x="-22" y="-40" width="44" height="16" rx="3" fill="#fff" stroke="#6b5a48" /><text y="-28" fontSize="9" textAnchor="middle" fontWeight="700">NO KICKING</text></g>
          {extra === 'boing' ? <g><rect x="300" y={SEA - 14} width="70" height="6" rx="3" fill="#E0B04F" /><line x1="306" y1={SEA - 8} x2="302" y2={SEA} stroke="#333" strokeWidth="3" /><line x1="364" y1={SEA - 8} x2="368" y2={SEA} stroke="#333" strokeWidth="3" /></g> : null}

          <Stick x={kx} y={GROUND} kick={phase !== 'ready' && kx >= 205 ? 1 : 0} flail={phase === 'run' ? kx / 9 : 0} color="#BE5C3B" />
          {extra === 'chute' && phase !== 'ready' && v.t > 30 ? <g transform={`translate(${v.x} ${v.y - 70})`}><path d="M-34 0 Q0 -40 34 0 Z" fill="#E58C7A" /><line x1="-34" y1="0" x2="-6" y2="22" stroke="#333" /><line x1="34" y1="0" x2="6" y2="22" stroke="#333" /></g> : null}
          {extra === 'eagle' && v.t > 25 ? <text x={v.x - 20} y={v.y - 62} fontSize="40">🦅</text> : null}
          <Stick x={v.x} y={v.y} rot={v.rot} name={who} flail={phase === 'fly' ? v.t / 2 : 0} hurt={phase === 'fly' || phase === 'done'} />

          {phase !== 'done' ? (
            <g transform={`translate(${bubbleX} ${bubbleY})`}>
              <rect x="-95" y="-22" width="190" height="30" rx="10" fill="#fff" stroke="#211C16" strokeWidth="1.5" />
              <text y="-2" textAnchor="middle" fontSize="12" fontWeight="700">{line}</text>
            </g>
          ) : null}
          {phase === 'done' && v.y >= SEA - 10 ? <text x={v.x - 22} y={SEA + 4} fontSize="34">💦</text> : null}
        </svg>
        {phase === 'ready' ? <div className="ck-hint">Tap anywhere to KICK — stop the bar near the top for a big one</div> : null}
      </div>
      <div className="ck-power"><div style={{ width: `${power}%`, background: power > 80 ? '#D9614E' : power > 45 ? '#E0B04F' : '#5BB98B' }} /><span>POWER</span></div>
      {ending ? (
        <div className="ck-end">
          <span style={{ fontSize: 30 }}>{ending.emoji}</span>
          <p style={{ margin: 0 }}>{ending.text}{dist && dist >= best && ending.emoji !== '🤸' && ending.emoji !== '🦅' ? ' 🏆 New record!' : ''}</p>
          <button className="btn" onClick={again}>Again!</button>
        </div>
      ) : null}
    </section>
  )
}
