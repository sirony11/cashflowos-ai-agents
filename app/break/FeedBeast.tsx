'use client'
import { useRef, useState } from 'react'

// Feed the Beast: name someone, pick a shark, crocodile or piranhas, walk them off the plank.
// Cartoon only (no gore) — the name stays on this screen, nothing is saved.
type Beast = 'shark' | 'croc' | 'piranha'
type Phase = 'ready' | 'walk' | 'fall' | 'attack' | 'done'

const BEASTS: Record<Beast, { emoji: string; label: string; sound: string }> = {
  shark: { emoji: '🦈', label: 'Huge shark', sound: 'CHOMP!' },
  croc: { emoji: '🐊', label: 'Crocodile', sound: 'SNAP!' },
  piranha: { emoji: '🐟', label: 'Piranhas', sound: 'nom nom nom nom' },
}
const LAST_WORDS = ['Is this about the overdue memo?', 'I can explain the projections!', 'Wait, I brought snacks!', 'Can I at least finish my kopi?', 'This wasn\'t in my KPI!', 'I\'m not even that tasty!']
const ENDINGS: Record<Beast, string[]> = {
  shark: [
    '*BURP* The shark spat out one shoe and a lanyard.',
    'The shark gave it 2 stars: "Chewy. Too much stress."',
    'Gone in one gulp. The shark is now asking for the credit paper.',
    'The shark spat them back out: "Tastes like overtime." 🤢',
  ],
  croc: [
    'The croc rolled over three times and now wears their tie.',
    'SNAP! The croc kept the laptop. 47 unread emails included.',
    'The croc smiled. Crocs always smile. Nobody knows why.',
    'The croc spat them out: "Too many KPIs. Indigestion." 🤢',
  ],
  piranha: [
    'The piranhas finished in 4.2 seconds. Only the name tag floated up.',
    'Piranha review: ⭐⭐⭐⭐⭐ "Fast service, would nibble again."',
    'The piranhas left the socks. Nobody wants the socks.',
    'The piranhas swam away screaming: "Too spicy!" 🌶️',
  ],
}

function snd(f1: number, f2: number, dur: number, type: OscillatorType = 'sawtooth') {
  try {
    const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur)
    g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(c.destination); o.start(); o.stop(t + dur)
  } catch { /* no sound */ }
}

const PLANK_END = 330, DECK = 150, WATER = 230

export default function FeedBeast() {
  const [name, setName] = useState('')
  const [beast, setBeast] = useState<Beast>('shark')
  const [phase, setPhase] = useState<Phase>('ready')
  const [p, setP] = useState({ x: 120, y: DECK, rot: 0 })   // person
  const [b, setB] = useState({ y: 330, open: 0, t: 0 })      // beast
  const [line, setLine] = useState(LAST_WORDS[0])
  const [end, setEnd] = useState('')
  const [fed, setFed] = useState<Record<Beast, number>>({ shark: 0, croc: 0, piranha: 0 })
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const who = name.trim() || 'Someone'
  const B = BEASTS[beast]

  function go() {
    if (phase !== 'ready') return
    setLine(LAST_WORDS[Math.floor(Math.random() * LAST_WORDS.length)])
    setPhase('walk')
    let x = 120, y = DECK, vy = 0, rot = 0, t = 0, by = 330, stage: Phase = 'walk'
    timer.current = setInterval(() => {
      t++
      if (stage === 'walk') {
        x += 3.2
        if (x >= PLANK_END) { stage = 'fall'; setPhase('fall'); snd(900, 200, 0.8, 'sine') }
      } else if (stage === 'fall') {
        x += 1.2; vy += 0.45; y += vy; rot += 7
        by = Math.max(WATER - 10, by - 5)                     // beast rises to meet them
        if (y >= WATER - 20) { stage = 'attack'; setPhase('attack'); t = 0; snd(200, 50, 0.25, 'square') }
      } else if (stage === 'attack') {
        const chomp = beast === 'piranha' ? 3 : 1
        setB({ y: by, open: Math.abs(Math.sin(t / (beast === 'piranha' ? 2 : 4))), t })
        if (t % (beast === 'piranha' ? 6 : 14) === 0) snd(beast === 'piranha' ? 500 : 140, 60, 0.12, 'square')
        y += 0.6; rot += 3 * chomp
        if (t > 70) {
          clearInterval(timer.current!)
          snd(90, 40, 0.5, 'sawtooth') // burp
          const list = ENDINGS[beast]
          setEnd(list[Math.floor(Math.random() * list.length)])
          setFed(f => ({ ...f, [beast]: f[beast] + 1 }))
          setPhase('done')
          return
        }
      }
      setP({ x, y, rot }); if (stage !== 'attack') setB(o => ({ ...o, y: by, t }))
    }, 25)
  }

  function reset() {
    if (timer.current) clearInterval(timer.current)
    setPhase('ready'); setP({ x: 120, y: DECK, rot: 0 }); setB({ y: 330, open: 0, t: 0 }); setEnd('')
  }

  const showPerson = phase !== 'done' && !(phase === 'attack' && b.t > 40)
  const swarm = Array.from({ length: 9 }, (_, i) => ({
    dx: Math.cos(i * 0.7 + b.t / 3) * (20 + (i % 3) * 14), dy: Math.sin(i * 1.3 + b.t / 2) * 14, flip: i % 2,
  }))

  return (
    <section className="dash-card">
      <div className="dash-head">
        <h2>Feed the beast</h2>
        <span className="cap">🦈 {fed.shark} · 🐊 {fed.croc} · 🐟 {fed.piranha}</span>
      </div>
      <label className="cap">Who&apos;s walking the plank? (stays on your screen only)
        <input className="tt-select" style={{ display: 'block', marginTop: 4 }} maxLength={18} value={name} disabled={phase !== 'ready'}
          onChange={e => setName(e.target.value)} placeholder="Type a name" />
      </label>
      <div className="fb-pick">
        {(Object.keys(BEASTS) as Beast[]).map(k => (
          <button key={k} className={`fb-beast${beast === k ? ' on' : ''}`} disabled={phase !== 'ready'} onClick={() => setBeast(k)}>
            <span>{k === 'piranha' ? '🐟🐟🐟' : BEASTS[k].emoji}</span>{BEASTS[k].label}
          </button>
        ))}
      </div>

      <div className="fb-stage">
        <svg viewBox="0 0 600 320" className="ck-svg">
          <defs><linearGradient id="fbSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFD9B0" /><stop offset="1" stopColor="#FFF4E0" /></linearGradient>
            <linearGradient id="fbSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3E8FA0" /><stop offset="1" stopColor="#1E4F66" /></linearGradient></defs>
          <rect width="600" height="320" fill="url(#fbSky)" />
          <circle cx="480" cy="70" r="30" fill="#FF9F5A" />
          <rect y={WATER} width="600" height={320 - WATER} fill="url(#fbSea)" />
          {/* pirate deck + plank */}
          <rect x="0" y={DECK + 14} width="200" height="90" fill="#7A5232" />
          <rect x="0" y={DECK + 14} width="200" height="6" fill="#5B3B22" />
          <line x1="60" y1={DECK + 14} x2="60" y2="20" stroke="#5B3B22" strokeWidth="6" />
          <path d="M60 28 L112 44 L60 60 Z" fill="#211C16" /><text x="76" y="49" fontSize="13">☠️</text>
          <rect x="180" y={DECK + 11} width={PLANK_END - 160} height="7" rx="2" fill="#B9874F" stroke="#7A5232"
            transform={phase === 'fall' || phase === 'attack' || phase === 'done' ? `rotate(4 180 ${DECK + 14})` : undefined} />

          {/* beast */}
          {beast === 'piranha'
            ? swarm.map((s, i) => (
              <text key={i} x={PLANK_END + 20 + s.dx} y={b.y + 30 + s.dy} fontSize="28" textAnchor="middle"
                transform={s.flip ? `scale(-1 1) translate(${-2 * (PLANK_END + 20 + s.dx)} 0)` : undefined}>🐟</text>
            ))
            : <text x={PLANK_END + 20} y={b.y + 50} fontSize={beast === 'shark' ? 110 : 96} textAnchor="middle"
                transform={`rotate(${-35 - b.open * 25} ${PLANK_END + 20} ${b.y + 20})`}>{B.emoji}</text>}

          {/* person */}
          {showPerson ? (
            <g transform={`translate(${p.x} ${p.y}) rotate(${p.rot})`}>
              <text y={-62} textAnchor="middle" fontSize="13" fontWeight="800" fill="#7C6FE0" transform={`rotate(${-p.rot})`}>{who}</text>
              <circle cy={-42} r={10} fill="#fff" stroke="#211C16" strokeWidth={3} />
              {phase === 'ready' || phase === 'walk'
                ? <><circle cx={-3} cy={-44} r={1.6} /><circle cx={4} cy={-44} r={1.6} /><path d="M-3 -38 q3.5 -2 7 0" stroke="#211C16" strokeWidth={1.5} fill="none" /></>
                : <><circle cx={-3} cy={-44} r={2.6} fill="none" stroke="#211C16" /><circle cx={4} cy={-44} r={2.6} fill="none" stroke="#211C16" /><ellipse cy={-37} rx={3} ry={3.5} /></>}
              <line y1={-32} y2={-5} stroke="#211C16" strokeWidth={3} strokeLinecap="round" />
              <line y1={-25} x2={-14} y2={phase === 'walk' || phase === 'ready' ? -12 : -40} stroke="#211C16" strokeWidth={3} strokeLinecap="round" />
              <line y1={-25} x2={14} y2={phase === 'walk' || phase === 'ready' ? -12 : -40} stroke="#211C16" strokeWidth={3} strokeLinecap="round" />
              <line y1={-5} x2={-9 + (phase === 'walk' ? Math.sin(p.x / 6) * 6 : 0)} y2={14} stroke="#211C16" strokeWidth={3} strokeLinecap="round" />
              <line y1={-5} x2={9 - (phase === 'walk' ? Math.sin(p.x / 6) * 6 : 0)} y2={14} stroke="#211C16" strokeWidth={3} strokeLinecap="round" />
            </g>
          ) : null}

          {phase === 'ready' || phase === 'walk' ? (
            <g transform={`translate(${Math.min(Math.max(p.x, 110), 470)} ${p.y - 92})`}>
              <rect x="-100" y="-22" width="200" height="30" rx="10" fill="#fff" stroke="#211C16" strokeWidth="1.5" />
              <text y="-2" textAnchor="middle" fontSize="12" fontWeight="700">{line}</text>
            </g>
          ) : null}
          {phase === 'fall' ? <text x={p.x + 30} y={p.y - 40} fontSize="18" fontWeight="900" fill="#fff" stroke="#211C16" strokeWidth="0.8">AAAAH!</text> : null}
          {phase === 'attack' ? <>
            <text x={PLANK_END - 40} y={WATER - 40} fontSize="30" fontWeight="900" fill="#E0B04F" stroke="#3a2c08" strokeWidth="1.2"
              transform={`rotate(${-8 + (b.t % 6)} ${PLANK_END} ${WATER - 50})`}>{B.sound}</text>
            <text x={PLANK_END - 30} y={WATER + 6} fontSize="30">💦</text><text x={PLANK_END + 50} y={WATER + 10} fontSize="24">💦</text>
          </> : null}
          {phase === 'done' ? <>
            <text x={PLANK_END + 10} y={WATER - 20} fontSize="26" fontWeight="900" fill="#fff" stroke="#211C16" strokeWidth="0.8">*BURP*</text>
            <text x={PLANK_END + 90} y={WATER + 22} fontSize="22">👞</text>
            <text x={PLANK_END - 60} y={WATER + 30} fontSize="20">🪪</text>
          </> : null}
        </svg>
        {phase === 'ready' ? <button className="btn fb-go" onClick={go}>👉 Walk the plank!</button> : null}
      </div>

      {phase === 'done' ? (
        <div className="ck-end">
          <span style={{ fontSize: 30 }}>{beast === 'piranha' ? '🐟' : B.emoji}</span>
          <p style={{ margin: 0 }}>{end.replace('them', who).replace('their', `${who}'s`)}</p>
          <button className="btn" onClick={reset}>Feed another</button>
        </div>
      ) : null}
    </section>
  )
}
