'use client'
import { useEffect, useRef, useState } from 'react'

// Feed the Beast: name someone, pick a monster shark, crocodile or piranha swarm,
// walk them off the plank. Scary-cartoon (no gore). Name stays on this screen only.
type Beast = 'shark' | 'croc' | 'piranha'
type Phase = 'ready' | 'walk' | 'fall' | 'eat' | 'done'

const BEASTS: Record<Beast, { label: string; sound: string }> = {
  shark: { label: 'Monster shark', sound: 'CHOMP!' },
  croc: { label: 'Killer croc', sound: 'SNAP!' },
  piranha: { label: 'Piranha swarm', sound: 'NOMNOMNOM' },
}
const LAST_WORDS = ['Is this about the overdue memo?', 'I can explain the projections!', 'Wait, I brought snacks!', 'Can I at least finish my kopi?', 'This wasn\'t in my KPI!', 'I\'m not even that tasty!', 'Let me check with Credit first—']
const MUFFLED = ['mmf! I\'ll submit by Friday! mmf!', 'hrrmf… can we take this offline?', 'mmmf… my phone is still on 5%!', '…is there Wi-Fi in here?', 'mmf! This is going in my appraisal!', '…ok it\'s actually quite warm in here', 'hello? HR? mmmf…']
const ENDINGS: Record<Beast, string[]> = {
  shark: ['The shark gave it 2 stars: "Chewy. Way too much stress."', 'Gone in one gulp. The shark is now asking for the credit paper.', 'The shark kept the laptop. 47 unread emails included.', 'The shark spat out the tie. Even sharks have standards.'],
  croc: ['The croc did three death rolls and now wears the lanyard.', 'The croc smiled. Crocs always smile. Nobody knows why.', 'The croc filed a complaint: "Too many KPIs. Indigestion."', 'The croc kept one shoe as a trophy.'],
  piranha: ['Done in 4.2 seconds. Only the name tag floated up.', 'Piranha review: ⭐⭐⭐⭐⭐ "Fast service, would nibble again."', 'The piranhas left the socks. Nobody wants the socks.', 'The piranhas swam off screaming "TOO SPICY!" 🌶️'],
}
const SPIT = ['👞', '👔', '📱', '🪪', '☕', '👓']

function tone(f1: number, f2: number, dur: number, type: OscillatorType = 'sawtooth', vol = 0.09) {
  try {
    const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(c.destination); o.start(); o.stop(t + dur)
  } catch { /* no sound */ }
}

/* ---------- scary beasts (drawn facing right, mouth at local 0,0) ---------- */
function Teeth({ x1, x2, y, down, n, size = 9 }: { x1: number; x2: number; y: number; down: boolean; n: number; size?: number }) {
  const w = (x2 - x1) / n
  return <path d={Array.from({ length: n }, (_, i) => `M${x1 + i * w} ${y} l${w / 2} ${down ? size : -size} l${w / 2} ${down ? -size : size}`).join(' ')} fill="#FFFDF2" stroke="#8a8270" strokeWidth=".6" />
}
function Shark({ open, angry }: { open: number; angry: boolean }) {
  const up = -open * 38, dn = open * 26
  return (
    <g>
      <path d="M-230 -10 Q-150 -70 -40 -48 L-20 -45 L-20 30 Q-150 60 -230 10 Z" fill="#5E6B78" />
      <path d="M-180 -55 L-150 -125 L-120 -52 Z" fill="#4C5762" />
      <path d="M-235 0 L-290 -55 L-270 0 L-290 50 Z" fill="#4C5762" />
      <path d="M-200 25 Q-130 45 -40 25 L-20 28 Q-150 62 -220 20 Z" fill="#D8DEE3" />
      {[-80, -68, -56].map(x => <path key={x} d={`M${x} -20 q-5 15 0 30`} stroke="#3B444D" strokeWidth="3" fill="none" />)}
      <g transform={`rotate(${up} -40 0)`}>
        <path d="M-40 -48 Q20 -40 40 -6 L-40 -4 Z" fill="#5E6B78" />
        <path d="M-40 -4 L40 -6 Q30 -14 -40 -12 Z" fill="#7A1F2B" />
        <Teeth x1={-36} x2={36} y={-6} down n={9} size={12} />
        <ellipse cx="-12" cy="-30" rx="9" ry="7" fill="#fff" />
        <circle cx="-10" cy="-30" r="5" fill={angry ? '#E0242B' : '#111'} />
        <path d="M-26 -42 L2 -34" stroke="#222" strokeWidth="4" strokeLinecap="round" />
        <path d="M-30 -22 l8 -14 M-24 -20 l8 -14" stroke="#AEB6BE" strokeWidth="2" />
      </g>
      <g transform={`rotate(${dn} -40 0)`}>
        <path d="M-40 0 L32 2 Q10 30 -40 30 Z" fill="#D8DEE3" />
        <path d="M-40 0 L32 2 Q20 10 -40 10 Z" fill="#7A1F2B" />
        <Teeth x1={-34} x2={30} y={2} down={false} n={8} size={11} />
      </g>
    </g>
  )
}
function Croc({ open, angry }: { open: number; angry: boolean }) {
  const up = -open * 42, dn = open * 14
  return (
    <g>
      <path d="M-260 0 Q-200 -40 -60 -28 L-60 22 Q-200 40 -260 10 Z" fill="#3F6B35" />
      {[-220, -190, -160, -130, -100].map(x => <path key={x} d={`M${x} -30 l8 -14 l8 14 Z`} fill="#2F5228" />)}
      <path d="M-240 14 Q-150 34 -60 20 L-60 22 Q-180 42 -250 14 Z" fill="#B9C98A" />
      <g transform={`rotate(${up} -60 0)`}>
        <path d="M-60 -28 L70 -14 Q80 -8 70 -2 L-60 -2 Z" fill="#4C7F40" />
        <path d="M-60 -2 L70 -2 L70 -8 L-60 -10 Z" fill="#8E2632" />
        <Teeth x1={-52} x2={66} y={-2} down n={14} size={10} />
        <ellipse cx="-40" cy="-36" rx="14" ry="11" fill="#4C7F40" />
        <ellipse cx="-38" cy="-38" rx="9" ry="7" fill={angry ? '#FFCF33' : '#E4D26A'} />
        <rect x="-39.5" y="-44" width="3" height="12" rx="1.5" fill="#111" />
        <path d="M-52 -48 L-26 -42" stroke="#1d3318" strokeWidth="4" strokeLinecap="round" />
        <circle cx="62" cy="-16" r="2" fill="#1d3318" /><circle cx="54" cy="-17" r="2" fill="#1d3318" />
      </g>
      <g transform={`rotate(${dn} -60 0)`}>
        <path d="M-60 2 L66 2 Q72 8 64 14 L-60 22 Z" fill="#B9C98A" />
        <path d="M-60 2 L66 2 L64 6 L-60 8 Z" fill="#8E2632" />
        <Teeth x1={-50} x2={62} y={3} down={false} n={13} size={9} />
      </g>
    </g>
  )
}
function Piranha({ open }: { open: number }) {
  return (
    <g>
      <path d="M-34 0 L-48 -14 L-46 0 L-48 14 Z" fill="#3B3F4A" />
      <ellipse cx="-8" cy="0" rx="28" ry="20" fill="#4A505E" />
      <path d="M-30 6 Q-8 24 18 8 Q4 14 -30 6 Z" fill="#D9432F" />
      <path d="M-14 -20 l6 -10 l6 10 Z" fill="#3B3F4A" />
      <circle cx="6" cy="-6" r="5" fill="#FFCF33" /><circle cx="7" cy="-6" r="2.4" fill="#111" />
      <path d="M-2 -14 L14 -9" stroke="#111" strokeWidth="2.5" strokeLinecap="round" />
      <g transform={`rotate(${open * 20} 14 4)`}>
        <path d="M10 4 L26 6 Q22 16 8 14 Z" fill="#4A505E" />
        <Teeth x1={12} x2={25} y={6} down={false} n={4} size={6} />
      </g>
      <Teeth x1={12} x2={24} y={2} down n={4} size={5} />
    </g>
  )
}

const PLANK_END = 330, DECK = 150, WATER = 230
const MOUTH = { x: PLANK_END + 30, y: WATER - 34 }

type S = { phase: Phase; t: number; px: number; py: number; prot: number; open: number; rise: number }
const START: S = { phase: 'ready', t: 0, px: 120, py: DECK, prot: 0, open: 0, rise: 0 }

export default function FeedBeast() {
  const [name, setName] = useState('')
  const [beast, setBeast] = useState<Beast>('shark')
  const [s, setS] = useState<S>(START)
  const [line, setLine] = useState(LAST_WORDS[0])
  const [muffle, setMuffle] = useState(MUFFLED[0])
  const [end, setEnd] = useState('')
  const [fed, setFed] = useState<Record<Beast, number>>({ shark: 0, croc: 0, piranha: 0 })
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const [amb, setAmb] = useState(0)                       // ambient lurking motion
  useEffect(() => { const id = setInterval(() => setAmb(a => a + 1), 40); return () => clearInterval(id) }, [])
  useEffect(() => () => { if (timer.current) clearInterval(timer.current) }, [])
  const who = name.trim() || 'Someone'

  function go() {
    if (s.phase !== 'ready') return
    setLine(LAST_WORDS[Math.floor(Math.random() * LAST_WORDS.length)])
    setMuffle(MUFFLED[Math.floor(Math.random() * MUFFLED.length)])
    let st: S = { ...START, phase: 'walk' }, vy = 0
    timer.current = setInterval(() => {
      st = { ...st, t: st.t + 1 }
      if (st.phase === 'walk') {
        st.px += 2.6
        if (st.t % 22 === 0) tone(st.t % 44 ? 82 : 87, 70, 0.35, 'sine', 0.18) // dun… dun…
        if (st.px >= PLANK_END) { st.phase = 'fall'; st.t = 0; tone(900, 180, 0.9, 'sine') }
      } else if (st.phase === 'fall') {
        st.px += 0.8; vy += 0.42; st.py += vy; st.prot += 9
        st.rise = Math.min(1, st.rise + 0.06); st.open = Math.min(1, st.open + 0.08)
        if (st.t === 4) tone(120, 40, 0.7, 'sawtooth', 0.14)   // roar
        if (st.py >= MOUTH.y - 10) { st.phase = 'eat'; st.t = 0; tone(220, 50, 0.18, 'square', 0.15) }
      } else if (st.phase === 'eat') {
        const t = st.t
        st.open = t < 4 ? 1 - t / 4 : t < 90 ? 0.18 + Math.abs(Math.sin(t / (beast === 'piranha' ? 1.5 : 3.5))) * 0.22 : 0.1
        if (t < 90 && t % (beast === 'piranha' ? 4 : 9) === 0) tone(beast === 'piranha' ? 600 : 160, 70, 0.08, 'square', 0.06)
        if (t === 95) tone(95, 38, 0.7, 'sawtooth', 0.16) // BURP
        if (t > 150) {
          clearInterval(timer.current!)
          setEnd(ENDINGS[beast][Math.floor(Math.random() * ENDINGS[beast].length)])
          setFed(f => ({ ...f, [beast]: f[beast] + 1 }))
          st.phase = 'done'
        }
      }
      setS(st)
    }, 25)
  }
  function reset() { if (timer.current) clearInterval(timer.current); setS(START); setEnd('') }

  const { phase, t } = s
  const eating = phase === 'eat' || phase === 'done'
  const lunge = eating ? Math.max(0, 1 - t / 12) : s.rise
  const shake = phase === 'eat' && t < 25 ? { x: (Math.random() - .5) * 10, y: (Math.random() - .5) * 8 } : { x: 0, y: 0 }
  const dark = phase === 'fall' ? s.rise * 0.45 : phase === 'eat' ? Math.max(0, 0.45 - t / 140) : 0
  const angry = phase !== 'ready' && phase !== 'walk'
  const legs = phase === 'eat' && t >= 4 && t < 70
  const kick = Math.sin(t / 1.6) * 28
  const bulge = phase === 'eat' && t >= 4 && t < 90 ? 1 + Math.abs(Math.sin(t / 3)) * 0.12 : 1

  // beast placement: lurk under water while ready/walk, lunge to the mouth point when eating
  const by = MOUTH.y + (1 - (eating ? 1 : s.rise)) * 120 + (eating ? -lunge * 14 : 0)
  const beastTf = `translate(${MOUTH.x} ${by}) rotate(${beast === 'piranha' ? 0 : -28}) scale(${bulge} ${1 / bulge * (beast === 'piranha' ? 1 : 1)})`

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
            <svg viewBox={k === 'piranha' ? '-60 -30 100 60' : k === 'shark' ? '-300 -130 350 200' : '-270 -70 350 110'} width="90" height="44">
              {k === 'shark' ? <Shark open={0.7} angry /> : k === 'croc' ? <Croc open={0.7} angry /> : <Piranha open={1} />}
            </svg>
            {BEASTS[k].label}
          </button>
        ))}
      </div>

      <div className="fb-stage">
        <svg viewBox="0 0 600 320" className="ck-svg">
          <defs>
            <linearGradient id="fbSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F7B27A" /><stop offset="1" stopColor="#FFE9CC" /></linearGradient>
            <linearGradient id="fbSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2F7486" /><stop offset="1" stopColor="#0F2E40" /></linearGradient>
            <clipPath id="underwater"><rect y={WATER} width="600" height={320 - WATER} /></clipPath>
          </defs>
          <g transform={`translate(${shake.x} ${shake.y})`}>
            <rect width="600" height="320" fill="url(#fbSky)" />
            <circle cx="480" cy="70" r="30" fill="#FF8A4C" />
            <rect y={WATER} width="600" height={320 - WATER} fill="url(#fbSea)" />

            {/* lurking: fin / eyes / ripples circling */}
            {!eating && phase !== 'fall' ? (
              beast === 'shark' ? <path d={`M${400 + Math.sin(amb / 25) * 120} ${WATER + 2} l18 -34 l22 34 Z`} fill="#4C5762" />
                : beast === 'croc' ? <g transform={`translate(${430 + Math.sin(amb / 40) * 60} ${WATER - 4})`}><ellipse rx="34" ry="6" fill="#3F6B35" /><ellipse cx="-14" cy="-5" rx="7" ry="6" fill="#3F6B35" /><ellipse cx="6" cy="-5" rx="7" ry="6" fill="#3F6B35" /><ellipse cx="-14" cy="-6" rx="4" ry="3.5" fill="#FFCF33" /><ellipse cx="6" cy="-6" rx="4" ry="3.5" fill="#FFCF33" /><rect x="-15" y="-9" width="2" height="6" fill="#111" /><rect x="5" y="-9" width="2" height="6" fill="#111" /></g>
                  : <g>{Array.from({ length: 7 }, (_, i) => <ellipse key={i} cx={380 + i * 22 + Math.sin(amb / 6 + i) * 8} cy={WATER + 4} rx="8" ry="2.5" fill="none" stroke="#E6F7F7" strokeWidth="2" opacity=".8" />)}</g>
            ) : null}

            {/* deck + plank */}
            <rect x="0" y={DECK + 14} width="200" height="90" fill="#6B4528" />
            <rect x="0" y={DECK + 14} width="200" height="6" fill="#4A2E18" />
            <line x1="60" y1={DECK + 14} x2="60" y2="20" stroke="#4A2E18" strokeWidth="6" />
            <path d="M60 28 L112 44 L60 60 Z" fill="#211C16" /><text x="76" y="49" fontSize="13">☠️</text>
            <rect x="180" y={DECK + 11} width={PLANK_END - 160} height="7" rx="2" fill="#B9874F" stroke="#6B4528"
              transform={phase !== 'ready' && phase !== 'walk' ? `rotate(5 180 ${DECK + 14})` : undefined} />

            {/* the beast (piranhas swarm) */}
            {(phase === 'fall' || eating) && beast !== 'piranha' ? (
              <g transform={beastTf}>{beast === 'shark' ? <Shark open={s.open} angry={angry} /> : <Croc open={s.open} angry={angry} />}</g>
            ) : null}
            {(phase === 'fall' || eating) && beast === 'piranha' ? Array.from({ length: 11 }, (_, i) => {
              const a = i * 0.57 + t / (eating ? 2 : 5), r = eating ? 18 + (i % 3) * 10 : 40 + (i % 3) * 16
              const fx = MOUTH.x + Math.cos(a) * r, fy = (eating ? MOUTH.y + 4 : by) + Math.sin(a * 1.3) * (r * 0.6)
              return <g key={i} transform={`translate(${fx} ${fy}) scale(${(i % 2 ? -1 : 1) * 0.9} 0.9)`}><Piranha open={s.open + (i % 3) * 0.2} /></g>
            }) : null}

            {/* legs sticking out of the mouth, kicking */}
            {legs ? <g transform={`translate(${MOUTH.x + (beast === 'piranha' ? 0 : 18)} ${MOUTH.y - (beast === 'piranha' ? 10 : 22)})`}>
              <line x2={-14 + kick / 4} y2={-34} stroke="#211C16" strokeWidth="3.5" strokeLinecap="round" transform={`rotate(${kick})`} />
              <line x2={14 - kick / 4} y2={-34} stroke="#211C16" strokeWidth="3.5" strokeLinecap="round" transform={`rotate(${-kick})`} />
              <text x={-24 + kick / 3} y={-38} fontSize="16" transform={`rotate(${kick})`}>👞</text>
            </g> : null}
            {phase === 'eat' && t >= 30 && t < 70 ? <text x={MOUTH.x - 30} y={MOUTH.y - 70} fontSize="15" fontWeight="800" fill="#fff" stroke="#211C16" strokeWidth=".6">*muffled screaming*</text> : null}

            {/* the person before being eaten */}
            {!eating ? (
              <g transform={`translate(${s.px} ${s.py}) rotate(${s.prot})`}>
                <text y={-62} textAnchor="middle" fontSize="13" fontWeight="800" fill="#7C6FE0" transform={`rotate(${-s.prot})`}>{who}</text>
                <circle cy={-42} r={10} fill="#fff" stroke="#211C16" strokeWidth={3} />
                {phase === 'fall'
                  ? <><circle cx={-3} cy={-44} r={3} fill="none" stroke="#211C16" /><circle cx={4} cy={-44} r={3} fill="none" stroke="#211C16" /><ellipse cy={-36} rx={3.5} ry={4} /></>
                  : <><circle cx={-3} cy={-44} r={1.6} /><circle cx={4} cy={-44} r={1.6} /><path d="M-3 -38 q3.5 -2 7 0" stroke="#211C16" strokeWidth={1.5} fill="none" /></>}
                {phase === 'walk' && s.px > PLANK_END - 60 ? <text x={10} y={-50} fontSize="12">💦</text> : null}
                <line y1={-32} y2={-5} stroke="#211C16" strokeWidth={3} strokeLinecap="round" />
                <line y1={-25} x2={-14} y2={phase === 'fall' ? -44 : -12} stroke="#211C16" strokeWidth={3} strokeLinecap="round" />
                <line y1={-25} x2={14} y2={phase === 'fall' ? -44 : -12} stroke="#211C16" strokeWidth={3} strokeLinecap="round" />
                <line y1={-5} x2={-9 + (phase === 'walk' ? Math.sin(s.px / 5) * 6 : 0)} y2={14} stroke="#211C16" strokeWidth={3} strokeLinecap="round" />
                <line y1={-5} x2={9 - (phase === 'walk' ? Math.sin(s.px / 5) * 6 : 0)} y2={14} stroke="#211C16" strokeWidth={3} strokeLinecap="round" />
              </g>
            ) : null}

            {/* spat-out belongings arcing away */}
            {phase === 'eat' && t > 70 ? SPIT.slice(0, 4).map((e, i) => {
              const k = t - 70 - i * 6; if (k < 0) return null
              const sx = MOUTH.x + (i % 2 ? 1 : -1) * k * (2 + i), sy = MOUTH.y - 40 - k * 4 + k * k * 0.09
              return <text key={i} x={sx} y={Math.min(sy, WATER + 10)} fontSize="22" transform={`rotate(${k * 14} ${sx} ${sy})`}>{e}</text>
            }) : null}
            {phase === 'eat' && t > 80 && t < 120 ? <text x={MOUTH.x + 60} y={MOUTH.y - 80} fontSize="12" fontWeight="700" fill="#211C16">📱 Boss calling…</text> : null}

            {/* sound words */}
            {phase === 'eat' && t < 30 ? <text x={MOUTH.x - 80} y={MOUTH.y - 95} fontSize="38" fontWeight="900" fill="#E0242B" stroke="#3a0a0a" strokeWidth="1.4"
              transform={`rotate(${-10 + (t % 4) * 3} ${MOUTH.x} ${MOUTH.y - 100})`}>{BEASTS[beast].sound}</text> : null}
            {phase === 'eat' && t >= 30 && t < 90 ? <text x={MOUTH.x + 40} y={MOUTH.y - 40} fontSize="18" fontWeight="900" fill="#fff" stroke="#211C16" strokeWidth=".7">munch munch</text> : null}
            {(phase === 'eat' && t >= 95) || phase === 'done' ? <>
              <text x={MOUTH.x - 40} y={MOUTH.y - 70} fontSize="34" fontWeight="900" fill="#9BD86B" stroke="#2a4a12" strokeWidth="1.2">*BUUURP*</text>
              <g transform={`translate(${Math.min(MOUTH.x + 30, 470)} ${MOUTH.y - 135})`}>
                <rect x="-120" y="-20" width="240" height="30" rx="10" fill="#fff" stroke="#211C16" strokeWidth="1.5" />
                <text y="0" textAnchor="middle" fontSize="11.5" fontWeight="700" fontStyle="italic">{who} (from inside): “{muffle}”</text>
              </g>
            </> : null}

            {/* speech before */}
            {phase === 'ready' || phase === 'walk' ? (
              <g transform={`translate(${Math.min(Math.max(s.px, 110), 470)} ${s.py - 92})`}>
                <rect x="-100" y="-22" width="200" height="30" rx="10" fill="#fff" stroke="#211C16" strokeWidth="1.5" />
                <text y="-2" textAnchor="middle" fontSize="12" fontWeight="700">{line}</text>
              </g>
            ) : null}
            {phase === 'fall' ? <text x={s.px + 26} y={s.py - 40} fontSize="18" fontWeight="900" fill="#fff" stroke="#211C16" strokeWidth=".8">NOOOOO!</text> : null}
            {phase === 'eat' && t < 20 ? <><text x={MOUTH.x - 50} y={WATER + 8} fontSize="30">💦</text><text x={MOUTH.x + 50} y={WATER + 12} fontSize="26">💦</text></> : null}

            <rect width="600" height="320" fill="#1a0505" opacity={dark} pointerEvents="none" />
          </g>
        </svg>
        {phase === 'ready' ? <button className="btn fb-go" onClick={go}>👉 Walk the plank!</button> : null}
      </div>

      {phase === 'done' ? (
        <div className="ck-end">
          <span style={{ fontSize: 30 }}>{beast === 'shark' ? '🦈' : beast === 'croc' ? '🐊' : '🐟'}</span>
          <p style={{ margin: 0 }}>{end}</p>
          <button className="btn" onClick={reset}>Feed another</button>
        </div>
      ) : null}
    </section>
  )
}
