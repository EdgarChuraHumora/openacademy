import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { buzz, play, setMusicRate, useMusic } from '../../../lib/sound'
import {
  LIVES,
  STARS_FOR_LIFE,
  legsPerSecond,
  moveLane,
  newRace,
  progressOf,
  rivalPosition,
  showNumber,
  stepRace,
  type Race,
  type Topic,
} from './race'

const OPI_COLOR = '#6C4CF5'

export interface Rival {
  id: string
  name: string
  color: string
  prog: number // avance en puertas la última vez que avisó
  speed: number // puertas por segundo en ese momento
  at: number // cuándo llegó ese aviso
  lane: number
  done: boolean
}

export interface GroupRace {
  seed: number
  name: string
  color: string
  rivals: () => Rival[]
  onState: (state: { prog: number; speed: number; lane: number; score: number; done: number }) => void
  onItem?: (gate: number, ok: boolean) => void // si acertó cada puerta
}

// Entre un aviso y otro se calcula por dónde va cada rival, sin pasarse de la siguiente puerta
const estimate = (r: Rival, now: number) =>
  r.done ? r.prog : Math.min(r.prog + (r.speed * (now - r.at)) / 1000, Math.floor(r.prog + 0.001) + 1.05)

// El dibujo de Opi en el color de cada jugador
let opiSvg: Promise<string> | null = null
const images = new Map<string, HTMLImageElement>()
function opiImage(color: string) {
  let img = images.get(color)
  if (!img) {
    img = new Image()
    images.set(color, img)
    const target = img
    opiSvg ??= fetch('/opi.svg').then((r) => r.text())
    opiSvg
      .then((svg) => {
        const own = color === OPI_COLOR ? svg : svg.replaceAll('#6C4CF5', color).replaceAll('#8E75FF', '#ffffff55')
        target.src = `data:image/svg+xml,${encodeURIComponent(own)}`
      })
      .catch(() => {
        opiSvg = null
      })
  }
  return img
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  size: number
  color: string
}

interface Scene {
  race: Race
  laneX: number
  time: number
  shake: number
  sparks: Spark[]
  color: string
  rivals: { rival: Rival; prog: number; x: number }[]
  mine: number
  css: (name: string) => string
}

// Dibuja la pista en perspectiva: lo que está lejos se ve más chico
function draw(ctx: CanvasRenderingContext2D, w: number, h: number, s: Scene) {
  const { race, time, css } = s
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
  if (s.shake > 0) ctx.translate((Math.random() - 0.5) * 22 * s.shake, (Math.random() - 0.5) * 16 * s.shake)

  // Cielo, cerros y campo
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.22)
  sky.addColorStop(0, '#8fd3ff')
  sky.addColorStop(1, '#e3f5ff')
  ctx.fillStyle = sky
  ctx.fillRect(-20, -20, w + 40, h * 0.22 + 20)
  poly([[0, h * 0.2], [w * 0.16, h * 0.06], [w * 0.34, h * 0.2]], '#a99bf0')
  poly([[w * 0.22, h * 0.2], [w * 0.47, h * 0.03], [w * 0.7, h * 0.2]], '#8e75ff')
  poly([[w * 0.42, h * 0.065], [w * 0.47, h * 0.03], [w * 0.52, h * 0.065], [w * 0.47, h * 0.08]], '#fff')
  poly([[w * 0.6, h * 0.2], [w * 0.84, h * 0.07], [w, h * 0.2]], '#a99bf0')
  ctx.fillStyle = '#8ed16f'
  ctx.fillRect(-20, h * 0.2, w + 40, h * 0.8 + 20)

  // Franjas del campo y pista: avanzan con el tiempo para dar sensación de velocidad
  const run = (time * 0.55) % 0.2
  for (let p = run - 0.2; p < 1.3; p += 0.2) {
    const a = Math.max(0, p)
    ctx.fillStyle = 'rgba(255,255,255,0.13)'
    ctx.fillRect(-20, y(a), w + 40, Math.max(0, y(p + 0.1) - y(a)))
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
  // Con buena racha aparecen líneas de velocidad a los costados
  if (race.streak >= 3 && race.slow <= 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'
    ctx.lineWidth = 3
    for (let i = 0; i < 8; i++) {
      const p = (time * 1.6 + i / 8) % 1
      const side = i % 2 ? 1 : -1
      const px = w / 2 + side * w * (0.24 + 0.34 * p)
      const py = h * (0.24 + 0.72 * p)
      ctx.beginPath()
      ctx.moveTo(px, py)
      ctx.lineTo(px + side * 26 * p, py + 34 * p)
      ctx.stroke()
    }
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const drawOpi = (img: HTMLImageElement, px: number, p: number, hopTime: number, name?: string, color?: string) => {
    const size = w * 0.27 * scale(p)
    const hop = Math.abs(Math.sin(hopTime * 9)) * 7 * scale(p)
    ctx.fillStyle = 'rgba(0,0,0,0.18)'
    ctx.beginPath()
    ctx.ellipse(px, y(p) + size * 0.42, size * 0.36, size * 0.09, 0, 0, Math.PI * 2)
    ctx.fill()
    if (img.complete && img.naturalWidth) ctx.drawImage(img, px - size / 2, y(p) - size * 0.55 - hop, size, size)
    if (name) {
      ctx.font = `800 ${Math.max(10, w * 0.036 * scale(p))}px Nunito, sans-serif`
      const tw = ctx.measureText(name).width + 12
      const ty = y(p) - size * 0.68 - hop
      ctx.fillStyle = color ?? '#000'
      ctx.beginPath()
      ctx.roundRect(px - tw / 2, ty - 9, tw, 18, 9)
      ctx.fill()
      ctx.fillStyle = '#fff'
      ctx.fillText(name, px, ty + 1)
    }
  }
  const drawMe = () => {
    drawOpi(opiImage(s.color), x(s.laneX, 1), 1, race.slow > 0 ? 0 : time)
    if (race.slow > 0) {
      ctx.font = `${w * 0.09}px sans-serif`
      ctx.fillText('💫', x(s.laneX, 1) + Math.sin(time * 10) * w * 0.05, y(1) - w * 0.2)
    }
  }

  // De lejos a cerca: puertas, rocas, rivales y Opi, cada uno en su lugar
  const layers: { p: number; paint: () => void }[] = [{ p: 1.02, paint: drawMe }]
  for (const t of race.things) {
    if (t.p <= 0) continue
    layers.push({
      p: t.p,
      paint: () => {
        const k = scale(t.p)
        const cy = y(t.p)
        ctx.globalAlpha = t.p > 1.02 ? 0.35 : Math.min(1, t.p * 8)
        if (t.kind === 'gate') {
          t.question.values.forEach((v, lane) => {
            const gw = w * 0.285 * k
            const gh = w * 0.2 * k
            const cx = x(lane, t.p)
            const good = t.done && v === t.question.answer
            ctx.fillStyle = css('--text')
            ctx.fillRect(cx - gw / 2, cy - gh, 4 * k, gh)
            ctx.fillRect(cx + gw / 2 - 4 * k, cy - gh, 4 * k, gh)
            ctx.fillStyle = good ? css('--green') : css('--primary')
            ctx.beginPath()
            ctx.roundRect(cx - gw / 2, cy - gh * 1.55, gw, gh * 0.95, 9 * k)
            ctx.fill()
            ctx.fillStyle = '#fff'
            ctx.font = `700 ${w * 0.1 * k}px Fredoka, sans-serif`
            ctx.fillText(showNumber(v), cx, cy - gh * 1.06)
          })
        } else {
          const r = w * 0.105 * k
          for (const lane of t.rocks) {
            const cx = x(lane, t.p)
            poly([[cx - r, cy], [cx - r * 0.75, cy - r * 0.8], [cx - r * 0.1, cy - r * 1.15], [cx + r * 0.7, cy - r * 0.8], [cx + r, cy]], '#7b7a8c')
            poly([[cx - r * 0.75, cy - r * 0.8], [cx - r * 0.1, cy - r * 1.15], [cx + r * 0.05, cy - r * 0.55], [cx - r * 0.45, cy - r * 0.35]], '#a3a2b3')
          }
          if (t.star !== null && !t.done) {
            ctx.font = `${w * 0.13 * k}px sans-serif`
            ctx.fillText('⭐', x(t.star, t.p), cy - r * 0.8)
          }
        }
        ctx.globalAlpha = 1
      },
    })
  }
  s.rivals.forEach(({ rival, prog, x: laneX }, i) => {
    const p = rivalPosition(s.mine, prog)
    if (p < 0.04 || p > 1.2) return
    // Si van pegados, se corren un poquito para que se vean los dos
    const side = (i % 2 ? 1 : -1) * 0.16
    layers.push({
      p,
      paint: () => {
        ctx.globalAlpha = p > 1.03 ? 0.7 : Math.min(1, p * 6)
        drawOpi(opiImage(rival.color), x(laneX + side, p), p, time + i, rival.name, rival.color)
        ctx.globalAlpha = 1
      },
    })
  })
  layers.sort((a, b) => a.p - b.p).forEach((l) => l.paint())

  for (const k of s.sparks) {
    ctx.globalAlpha = Math.max(0, Math.min(1, k.life * 2))
    ctx.fillStyle = k.color
    ctx.fillRect(k.x * w - k.size / 2, k.y * h - k.size / 2, k.size, k.size)
  }
  ctx.globalAlpha = 1
}

interface RaceTrackProps {
  topic: Topic
  group?: GroupRace // si falta, corre solo
  countdown?: boolean
  onOver: (race: Race, ms: number) => void
}

const hudOf = (r: Race) => ({ text: r.question.text, lives: r.lives, stars: r.stars, gates: r.gates, event: r.event })

export default function RaceTrack({ topic, group, countdown = true, onOver }: RaceTrackProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [race] = useState(() => newRace(topic, group?.seed))
  const [hud, setHud] = useState(() => hudOf(race))
  const [places, setPlaces] = useState<{ id: string; name: string; color: string; prog: number }[]>([])
  const [paused, setPaused] = useState(false)
  const [count, setCount] = useState(countdown ? 3 : 0) // cuenta regresiva
  const latest = useRef({ onOver, group })
  latest.current = { onOver, group }
  const startedAt = useRef(0)
  const isGroup = race.group

  useEffect(() => {
    if (count === 0 || paused) return
    play('count')
    const t = window.setTimeout(() => {
      if (count === 1) play('go')
      setCount(count - 1)
    }, 800)
    return () => clearTimeout(t)
  }, [count, paused])

  const running = count === 0 && !paused
  useMusic(running ? 'carrera' : null)
  useEffect(() => {
    if (running) setMusicRate(1 + (hud.gates / race.goal) * 0.28)
  }, [running, hud.gates, race.goal])

  function go(lane: number) {
    const before = race.lane
    moveLane(race, lane)
    if (race.lane !== before) play('whoosh')
  }

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const styles = getComputedStyle(document.documentElement)
    const css = (name: string) => styles.getPropertyValue(name).trim()
    const smooth = new Map<string, { prog: number; x: number }>()
    const sparks: Spark[] = []
    let frame = 0
    let last = performance.now()
    let time = 0
    let shake = 0
    let laneX = race.lane
    let shown = ''
    let seenEvent = race.event?.id ?? 0
    let sentKey = ''
    let sentAt = 0
    let placesAt = 0
    if (running && !startedAt.current) startedAt.current = last

    const burst = (colors: string[], n: number) => {
      const x = 0.5 + (race.lane - 1) * 0.31
      for (let i = 0; i < n; i++) {
        sparks.push({ x, y: 0.72, vx: (Math.random() - 0.5) * 1.1, vy: -0.25 - Math.random() * 0.7, life: 0.5 + Math.random() * 0.4, size: 4 + Math.random() * 7, color: colors[i % colors.length] })
      }
    }

    const react = () => {
      const e = race.event
      if (!e || e.id === seenEvent) return
      seenEvent = e.id
      if (e.kind === 'ok' || e.kind === 'wrong') latest.current.group?.onItem?.(race.gates - 1, e.kind === 'ok')
      if (e.kind === 'ok') {
        play('ok', race.streak - 1)
        burst(['#22c55e', '#ffc93c', '#ffffff'], 18)
      } else if (e.kind === 'star') {
        play('star')
        burst(['#ffc93c', '#ffffff'], 12)
      } else if (e.kind === 'life') {
        play('life')
        burst(['#f43f5e', '#ffffff'], 16)
      } else {
        play('hit')
        if (e.kind === 'wrong') play('wrong')
        buzz(140)
        shake = 1
        burst(e.kind === 'rock' ? ['#7b7a8c', '#a3a2b3', '#5c5b6b'] : ['#f43f5e', '#6c4cf5'], 20)
      }
    }

    const loop = (now: number) => {
      const real = Math.max(0, (now - last) / 1000)
      last = now
      // Solo: si el celular se traba, no salta de golpe. En grupo el tiempo es igual para todos
      let left = Math.min(isGroup ? 1 : 0.05, real)
      const dt = left
      const w = el.clientWidth
      const h = el.clientHeight
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr)
        el.height = Math.round(h * dpr)
      }
      if (running) {
        time += dt * (race.slow > 0 ? 0.3 : 1 + (isGroup ? 0.12 * Math.min(race.streak, 6) : 0))
        while (left > 0 && !race.over) {
          stepRace(race, Math.min(left, 0.05))
          left -= 0.05
          react()
        }
      }
      laneX += (race.lane - laneX) * Math.min(1, dt * 14)
      shake = Math.max(0, shake - dt * 2.8)
      for (const k of sparks) {
        k.life -= dt
        k.vy += 1.9 * dt
        k.x += k.vx * dt
        k.y += k.vy * dt
      }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].life <= 0) sparks.splice(i, 1)

      const mine = race.over ? race.gates : progressOf(race)
      const g = latest.current.group
      const rivals = (g?.rivals() ?? []).map((rival) => {
        const goal = estimate(rival, now)
        const s = smooth.get(rival.id) ?? { prog: goal, x: rival.lane }
        s.prog += (goal - s.prog) * Math.min(1, dt * 7)
        s.x += (rival.lane - s.x) * Math.min(1, dt * 10)
        smooth.set(rival.id, s)
        return { rival, prog: s.prog, x: s.x }
      })

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      draw(ctx, w, h, { race, laneX, time, shake, sparks, color: g?.color ?? OPI_COLOR, rivals, mine, css })

      const text = JSON.stringify(hudOf(race))
      if (text !== shown) {
        shown = text
        setHud(hudOf(race))
      }
      if (g && now - placesAt > 180) {
        placesAt = now
        setPlaces(
          [{ id: 'yo', name: g.name, color: g.color, prog: mine }, ...rivals.map((r) => ({ id: r.rival.id, name: r.rival.name, color: r.rival.color, prog: r.prog }))].sort((a, b) => b.prog - a.prog),
        )
      }
      // Avisa a los demás solo cuando algo cambia, y como mucho dos veces por segundo
      if (g && running && !race.over) {
        const key = `${race.gates}|${race.lane}|${race.slow > 0}`
        if (key !== sentKey && now - sentAt > 480) {
          sentKey = key
          sentAt = now
          g.onState({ prog: mine, speed: legsPerSecond(race), lane: race.lane, score: race.correct, done: race.gates })
        }
      }
      if (race.over) {
        const ms = now - startedAt.current
        window.setTimeout(() => latest.current.onOver(race, ms), isGroup ? 0 : 700)
        return
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [race, running, isGroup])

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') go(race.lane - 1)
      else if (e.key === 'ArrowRight' || e.key === 'd') go(race.lane + 1)
      else return
      e.preventDefault()
    }
    const hide = () => document.hidden && !isGroup && setPaused(true)
    window.addEventListener('keydown', keys)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('keydown', keys)
      document.removeEventListener('visibilitychange', hide)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [race, isGroup])

  const bad = hud.event?.kind === 'wrong' || hud.event?.kind === 'rock'
  const place = places.findIndex((p) => p.id === 'yo') + 1
  return (
    <section className="stack narrow race">
      {isGroup ? (
        <div className="race__places">
          {places.length > 1 && <strong className="race__place">{place || 1}.º</strong>}
          <div className="race__line" aria-label={`Vas en el puesto ${place || 1} de ${places.length || 1}`}>
            {[...places].reverse().map((p) => (
              <span key={p.id} className={p.id === 'yo' ? 'race__dot race__dot--me' : 'race__dot'} style={{ left: `${Math.min(100, (p.prog / race.goal) * 100)}%`, background: p.color }} title={p.name}>
                {p.name.slice(0, 1).toUpperCase()}
              </span>
            ))}
          </div>
          <span aria-hidden="true">🏁</span>
        </div>
      ) : (
        <div className="quiz-top">
          <Link to="/juegos" className="quiz-close" aria-label="Salir del juego">✕</Link>
          <div className="progress"><div className="progress__bar" style={{ width: `${(hud.gates / race.goal) * 100}%` }} /></div>
          <span aria-label={`${hud.lives} vidas`}>{'❤️'.repeat(hud.lives)}{'🤍'.repeat(Math.max(0, LIVES - hud.lives))}</span>
          <button className="race__pause" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Seguir' : 'Pausar'}>{paused ? '▶' : '⏸'}</button>
        </div>
      )}
      <p className="race__question" role="status">{hud.text}</p>
      <div className="race__track">
        <canvas
          ref={canvas}
          aria-label="Pista de tres carriles. Toca un carril para mover a Opi."
          onPointerDown={(e) => {
            const box = e.currentTarget.getBoundingClientRect()
            go(Math.floor(((e.clientX - box.left) / box.width) * 3))
          }}
        />
        {hud.event && <span key={hud.event.id} className={`race__event ${bad ? 'race__event--bad' : ''}`}>{hud.event.text}</span>}
        {(count > 0 || paused) && (
          <div className="race__cover">
            {paused ? <button className="btn btn--green" onClick={() => setPaused(false)}>▶ Seguir</button> : <strong key={count}>{count}</strong>}
          </div>
        )}
      </div>
      <p className="muted center">
        {isGroup
          ? 'Toca el carril o usa ← →. Acertar te acelera; una roca o un error te frenan.'
          : `Toca el carril o usa ← →. ⭐ ${hud.stars} (cada ${STARS_FOR_LIFE} recuperas una vida)`}
      </p>
    </section>
  )
}
