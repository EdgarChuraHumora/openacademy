import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Mascot from '../components/brand/Mascot'
import { GATES, LIVES, STARS_FOR_LIFE, moveLane, newRace, showNumber, stepRace, topicLabel, type Race, type Topic } from '../features/games/strategy/race'
import { useRecordGame } from '../lib/results'

const XP_PER_GATE = 3
const XP_FINISH = 15
const xpOf = (r: Race) => r.correct * XP_PER_GATE + (r.over === 'meta' ? XP_FINISH : 0)

// Lo que se muestra fuera del dibujo
const hudOf = (r: Race) => ({ text: r.question.text, lives: r.lives, stars: r.stars, gates: r.gates, event: r.event })

// Dibuja la pista en perspectiva: lo que está lejos se ve más chico
function draw(ctx: CanvasRenderingContext2D, w: number, h: number, race: Race, laneX: number, time: number, opi: HTMLImageElement, css: (name: string) => string) {
  const depth = (p: number) => Math.max(0, p) ** 1.7
  const scale = (p: number) => 0.24 + 0.76 * depth(p)
  const y = (p: number) => h * (0.2 + 0.6 * depth(p))
  const x = (lane: number, p: number) => w / 2 + (lane - 1) * w * 0.31 * scale(p)
  const poly = (points: number[][], fill: string) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    points.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)))
    ctx.fill()
  }

  // Cielo, cerros y campo
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.22)
  sky.addColorStop(0, '#8fd3ff')
  sky.addColorStop(1, '#e3f5ff')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h * 0.22)
  poly([[0, h * 0.2], [w * 0.16, h * 0.06], [w * 0.34, h * 0.2]], '#a99bf0')
  poly([[w * 0.22, h * 0.2], [w * 0.47, h * 0.03], [w * 0.7, h * 0.2]], '#8e75ff')
  poly([[w * 0.42, h * 0.065], [w * 0.47, h * 0.03], [w * 0.52, h * 0.065], [w * 0.47, h * 0.08]], '#fff')
  poly([[w * 0.6, h * 0.2], [w * 0.84, h * 0.07], [w, h * 0.2]], '#a99bf0')
  ctx.fillStyle = '#8ed16f'
  ctx.fillRect(0, h * 0.2, w, h * 0.8)

  // Franjas del campo y pista: avanzan con el tiempo para dar sensación de velocidad
  const run = (time * 0.55) % 0.2
  for (let p = run - 0.2; p < 1.3; p += 0.2) {
    const a = Math.max(0, p)
    ctx.fillStyle = 'rgba(255,255,255,0.13)'
    ctx.fillRect(0, y(a), w, Math.max(0, y(p + 0.1) - y(a)))
  }
  const edge = 1.55
  poly([[x(1 - edge, 0), y(0)], [x(1 + edge, 0), y(0)], [x(1 + edge, 1.35), y(1.35)], [x(1 - edge, 1.35), y(1.35)]], '#e8c58f')
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  for (const l of [0.5, 1.5]) {
    for (let p = run - 0.2; p < 1.3; p += 0.2) {
      const a = Math.max(0, p)
      const b = Math.max(0, p + 0.09)
      if (b <= a) continue
      ctx.lineWidth = 5 * scale(b)
      ctx.beginPath()
      ctx.moveTo(x(l, a), y(a))
      ctx.lineTo(x(l, b), y(b))
      ctx.stroke()
    }
  }

  const drawOpi = () => {
    const size = w * 0.27
    const px = x(laneX, 1)
    const hop = Math.abs(Math.sin(time * 9)) * 7
    ctx.fillStyle = 'rgba(0,0,0,0.18)'
    ctx.beginPath()
    ctx.ellipse(px, y(1) + size * 0.42, size * 0.36, size * 0.09, 0, 0, Math.PI * 2)
    ctx.fill()
    if (opi.complete && opi.naturalWidth) ctx.drawImage(opi, px - size / 2, y(1) - size * 0.55 - hop, size, size)
  }

  // De lejos a cerca; Opi va en su lugar
  const things = race.things.filter((t) => t.p > 0).sort((a, b) => a.p - b.p)
  let opiDrawn = false
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const t of things) {
    if (!opiDrawn && t.p > 1.02) {
      drawOpi()
      opiDrawn = true
    }
    const s = scale(t.p)
    const cy = y(t.p)
    ctx.globalAlpha = t.p > 1.02 ? 0.35 : Math.min(1, t.p * 8)
    if (t.kind === 'gate') {
      t.question.values.forEach((v, lane) => {
        const gw = w * 0.285 * s
        const gh = w * 0.2 * s
        const cx = x(lane, t.p)
        const good = t.done && v === t.question.answer
        ctx.fillStyle = css('--text')
        ctx.fillRect(cx - gw / 2, cy - gh, 4 * s, gh)
        ctx.fillRect(cx + gw / 2 - 4 * s, cy - gh, 4 * s, gh)
        ctx.fillStyle = good ? css('--green') : css('--primary')
        ctx.beginPath()
        ctx.roundRect(cx - gw / 2, cy - gh * 1.55, gw, gh * 0.95, 9 * s)
        ctx.fill()
        ctx.fillStyle = '#fff'
        ctx.font = `700 ${w * 0.1 * s}px Fredoka, sans-serif`
        ctx.fillText(showNumber(v), cx, cy - gh * 1.06)
      })
    } else {
      const r = w * 0.105 * s
      for (const lane of t.rocks) {
        const cx = x(lane, t.p)
        poly([[cx - r, cy], [cx - r * 0.75, cy - r * 0.8], [cx - r * 0.1, cy - r * 1.15], [cx + r * 0.7, cy - r * 0.8], [cx + r, cy]], '#7b7a8c')
        poly([[cx - r * 0.75, cy - r * 0.8], [cx - r * 0.1, cy - r * 1.15], [cx + r * 0.05, cy - r * 0.55], [cx - r * 0.45, cy - r * 0.35]], '#a3a2b3')
      }
      if (t.star !== null && !t.done) {
        ctx.font = `${w * 0.13 * s}px sans-serif`
        ctx.fillText('⭐', x(t.star, t.p), cy - r * 0.8)
      }
    }
    ctx.globalAlpha = 1
  }
  if (!opiDrawn) drawOpi()
}

function RaceTrack({ topic, onOver }: { topic: Topic; onOver: (race: Race) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const race = useRef<Race | null>(null)
  if (race.current === null) race.current = newRace(topic)
  const [hud, setHud] = useState(() => hudOf(race.current as Race))
  const [paused, setPaused] = useState(false)
  const [count, setCount] = useState(3) // cuenta regresiva
  const finished = useRef(onOver)
  finished.current = onOver

  useEffect(() => {
    if (count === 0 || paused) return
    const t = window.setTimeout(() => setCount(count - 1), 700)
    return () => clearTimeout(t)
  }, [count, paused])

  const running = count === 0 && !paused
  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    const r = race.current
    if (!el || !ctx || !r) return
    const opi = new Image()
    opi.src = '/opi.svg'
    const styles = getComputedStyle(document.documentElement)
    const css = (name: string) => styles.getPropertyValue(name).trim()
    let frame = 0
    let last = performance.now()
    let time = 0
    let laneX = r.lane
    let shown = ''

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000) // si el celular se traba, no salta de golpe
      last = now
      const w = el.clientWidth
      const h = el.clientHeight
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr)
        el.height = Math.round(h * dpr)
      }
      if (running) {
        time += dt
        stepRace(r, dt)
      }
      laneX += (r.lane - laneX) * Math.min(1, dt * 14)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      draw(ctx, w, h, r, laneX, time, opi, css)
      const now2 = JSON.stringify(hudOf(r))
      if (now2 !== shown) {
        shown = now2
        setHud(hudOf(r))
      }
      if (r.over) {
        window.setTimeout(() => finished.current(r), 900)
        return
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [running])

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const r = race.current
      if (!r) return
      if (e.key === 'ArrowLeft' || e.key === 'a') moveLane(r, r.lane - 1)
      else if (e.key === 'ArrowRight' || e.key === 'd') moveLane(r, r.lane + 1)
      else return
      e.preventDefault()
    }
    const hide = () => document.hidden && setPaused(true)
    window.addEventListener('keydown', keys)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('keydown', keys)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [])

  const bad = hud.event?.kind === 'wrong' || hud.event?.kind === 'rock'
  return (
    <section className="stack narrow race">
      <div className="quiz-top">
        <Link to="/juegos" className="quiz-close" aria-label="Salir del juego">✕</Link>
        <div className="progress"><div className="progress__bar" style={{ width: `${(hud.gates / GATES) * 100}%` }} /></div>
        <span aria-label={`${hud.lives} vidas`}>{'❤️'.repeat(hud.lives)}{'🤍'.repeat(Math.max(0, LIVES - hud.lives))}</span>
        <button className="race__pause" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Seguir' : 'Pausar'}>{paused ? '▶' : '⏸'}</button>
      </div>
      <p className="race__question" role="status">{hud.text}</p>
      <div className="race__track">
        <canvas
          ref={canvas}
          aria-label="Pista de tres carriles. Toca un carril para mover a Opi."
          onPointerDown={(e) => {
            const box = e.currentTarget.getBoundingClientRect()
            if (race.current) moveLane(race.current, Math.floor(((e.clientX - box.left) / box.width) * 3))
          }}
        />
        {hud.event && <span key={hud.event.id} className={`race__event ${bad ? 'race__event--bad' : ''}`}>{hud.event.text}</span>}
        {(count > 0 || paused) && (
          <div className="race__cover">
            {paused ? <button className="btn btn--green" onClick={() => setPaused(false)}>▶ Seguir</button> : <strong>{count}</strong>}
          </div>
        )}
      </div>
      <p className="muted center">Toca el carril o usa ← →. ⭐ {hud.stars} (cada {STARS_FOR_LIFE} recuperas una vida)</p>
    </section>
  )
}

export default function RacePage() {
  const record = useRecordGame()
  const [topic, setTopic] = useState<Topic>('tablas')
  const [round, setRound] = useState(0) // 0 = pantalla de inicio
  const [result, setResult] = useState<Race | null>(null)

  function start() {
    setResult(null)
    setRound((n) => n + 1)
  }

  function finish(race: Race) {
    setResult(race)
    if (race.gates > 0) record('juego:carrera-de-respuestas', race.correct, race.gates, xpOf(race))
  }

  if (result) {
    const won = result.over === 'meta'
    return (
      <section className="stack narrow center result">
        <Mascot size={140} mood={won ? 'celebrate' : 'sad'} />
        <h1>{won ? '¡Llegaste a la meta!' : 'Te quedaste sin vidas'}</h1>
        <div className="result__stats">
          <div><strong>{result.correct}/{result.gates}</strong><span>respuestas correctas</span></div>
          <div><strong>{result.bestStreak}</strong><span>mejor racha</span></div>
          <div><strong>+{xpOf(result)}</strong><span>XP</span></div>
        </div>
        <button className="btn" onClick={start}>Correr otra vez</button>
        <button className="btn btn--ghost" onClick={() => { setResult(null); setRound(0) }}>Cambiar tema</button>
        <Link to="/juegos" className="btn btn--ghost">Volver a juegos</Link>
      </section>
    )
  }

  if (round > 0) return <RaceTrack key={round} topic={topic} onOver={finish} />

  return (
    <section className="stack narrow">
      <div className="quiz-top">
        <Link to="/juegos" className="quiz-close" aria-label="Volver a juegos">✕</Link>
        <span className="badge">Juego de acción</span>
      </div>
      <div className="center stack">
        <Mascot size={110} />
        <h1>Carrera de respuestas</h1>
        <p className="muted">Corre con Opi, esquiva las rocas y cruza la puerta con la respuesta correcta.</p>
      </div>
      <div className="card pg-rules">
        <strong>Cómo se juega</strong>
        <ol>
          <li>Arriba sale una operación. <b>Cámbiate al carril</b> que tiene la respuesta.</li>
          <li>Una puerta equivocada o una roca te quita una vida. Tienes {LIVES}.</li>
          <li>Junta {STARS_FOR_LIFE} ⭐ para recuperar una vida. La meta está después de {GATES} puertas.</li>
        </ol>
      </div>
      <div className="card">
        <strong>¿Qué quieres practicar?</strong>
        <div className="filters">
          {(Object.keys(topicLabel) as Topic[]).map((t) => (
            <button key={t} className={`filter ${topic === t ? 'filter--active' : ''}`} onClick={() => setTopic(t)}>{topicLabel[t]}</button>
          ))}
        </div>
      </div>
      <button className="btn btn--green" onClick={start}>¡Correr!</button>
    </section>
  )
}
