import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Mascot from '../components/brand/Mascot'
import {
  LEVELS,
  divisor,
  parse,
  play,
  shortest,
  showTerm,
  sideOf,
  solved,
  type Equation,
  type Move,
  type Side,
  type Term,
} from '../features/games/strategy/unknown'
import type { OnFinish, OnItem, OnProgress } from '../features/games/catalog'
import { confetti } from '../lib/confetti'
import { useRecordGame } from '../lib/results'
import { play as playSound, useMusic } from '../lib/sound'

const KEY = 'oa-puzle-incognita'
const XP_PER_STAR = 5

// Estrellas ganadas en cada nivel (en este navegador)
function loadStars(): number[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return LEVELS.map((_, i) => Math.min(3, Number(raw[i]) || 0))
  } catch {
    return LEVELS.map(() => 0)
  }
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
const signed = (t: Term) => `${t.v < 0 ? '−' : ''}${showTerm(t)}`

function write(side: Term[]) {
  if (side.length === 0) return '0'
  return side.map((t, i) => (i === 0 ? signed(t) : `${t.v < 0 ? '−' : '+'} ${showTerm(t)}`)).join(' ')
}

// Explica cada movimiento con la regla que usa el profesor
function explain(eq: Equation, move: Move): string {
  if (move.type === 'divide') return `Dividiste ambos lados entre ${`${divisor(eq)}`.replace('-', '−')}.`
  const all = [...eq.left, ...eq.right]
  if (move.type === 'cross') {
    const t = all.find((o) => o.id === move.id) as Term
    return t.v > 0 ? `Restaste ${showTerm(t)} en ambos lados: por eso cambia de signo al pasar.` : `Sumaste ${showTerm(t)} en ambos lados: por eso cambia de signo al pasar.`
  }
  const a = all.find((o) => o.id === move.a) as Term
  const b = all.find((o) => o.id === move.b) as Term
  const v = a.v + b.v
  return v === 0 ? `${signed(a)} y ${signed(b)} se anulan: dan 0.` : `Juntaste ${signed(a)} con ${signed(b)}: ${signed({ ...a, v })}.`
}

interface LevelProps {
  index: number
  best: number
  onDone: (stars: number) => void
  onNext?: () => void
  onExit?: () => void
  challenge?: string // título en los retos: ahí no hay pistas ni se puede repetir
}

function Level({ index, best, onDone, onNext, onExit, challenge }: LevelProps) {
  const start = useMemo(() => parse(LEVELS[index]), [index])
  const par = useMemo(() => shortest(start)?.length ?? 0, [start])
  const [eq, setEq] = useState(start)
  const [history, setHistory] = useState<Equation[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [message, setMessage] = useState('Toca una ficha para moverla.')

  const x = solved(eq)
  const moves = history.length
  const stars = moves <= par ? 3 : moves <= par + 2 ? 2 : 1
  const canDivide = divisor(eq)

  function apply(move: Move) {
    const after = play(eq, move)
    if (!after) return
    playSound(move.type === 'cross' ? 'whoosh' : move.type === 'join' ? 'join' : 'star')
    setMessage(explain(eq, move))
    setHistory([...history, eq])
    setEq(after)
    setSelected(null)
    if (solved(after) !== null) {
      const used = moves + 1
      playSound('ok', 5)
      if (used <= par && !challenge) confetti()
      onDone(used <= par ? 3 : used <= par + 2 ? 2 : 1)
    }
  }

  function tap(t: Term) {
    if (x !== null) return
    if (selected === null || selected === t.id) {
      playSound('tap')
      setSelected(selected === t.id ? null : t.id)
      return
    }
    const a = [...eq.left, ...eq.right].find((o) => o.id === selected) as Term
    if (sideOf(eq, a.id) === sideOf(eq, t.id) && a.kind === t.kind) {
      apply({ type: 'join', a: a.id, b: t.id })
      return
    }
    if (sideOf(eq, a.id) === sideOf(eq, t.id)) setMessage('Solo se juntan fichas iguales: x con x, y número con número.')
    setSelected(t.id)
  }

  function hint() {
    const m = shortest(eq)?.[0]
    if (!m) return
    const text = (id: number) => signed([...eq.left, ...eq.right].find((t) => t.id === id) as Term)
    if (m.type === 'cross') setMessage(`💡 Prueba a pasar ${text(m.id)} al otro lado.`)
    else if (m.type === 'join') setMessage(`💡 Junta ${text(m.a)} con ${text(m.b)}.`)
    else setMessage('💡 Ya puedes dividir ambos lados.')
  }

  const side = (s: Side) => (
    <div className={`ux-side ${selected !== null && sideOf(eq, selected) !== s ? 'ux-side--target' : ''}`}>
      {eq[s].length === 0 && <span className="ux-zero">0</span>}
      {eq[s].map((t) => (
        <button
          key={t.id}
          className={`ux-tile ux-tile--${t.kind} ${selected === t.id ? 'ux-tile--on' : ''}`}
          aria-pressed={selected === t.id}
          aria-label={`${t.v < 0 ? 'menos' : 'más'} ${showTerm(t)}, lado ${s === 'left' ? 'izquierdo' : 'derecho'}`}
          onClick={() => tap(t)}
        >
          <small>{t.v < 0 ? '−' : '+'}</small>{showTerm(t)}
        </button>
      ))}
    </div>
  )

  return (
    <section className="stack narrow">
      <div className="quiz-top">
        {onExit && <button className="quiz-close ux-back" onClick={onExit} aria-label="Volver a los niveles">✕</button>}
        <strong className="ux-title">{challenge ?? `Nivel ${index + 1}`}</strong>
        <span className="quiz-count">{moves} mov. · meta {par}</span>
      </div>

      <p className="ux-equation">{write(eq.left)} = {write(eq.right)}</p>

      <div className={`ux-board ${x !== null ? 'ux-board--win' : ''}`}>
        {side('left')}
        <span className="ux-equals" aria-hidden="true">=</span>
        {side('right')}
      </div>

      <p className="pg-message" role="status">{message}</p>

      {x !== null ? (
        <div className="stack center result">
          <div className="stars" aria-label={`${stars} de 3 estrellas`}>
            {[1, 2, 3].map((n) => <span key={n} className={n <= stars ? 'star star--on' : 'star'}>★</span>)}
          </div>
          <h1>¡x = {`${x}`.replace('-', '−')}!</h1>
          <p className="muted">
            Lo lograste en {moves} movimientos{moves > par ? `; se puede en ${par}.` : ': ¡no se puede en menos!'}
            {stars > best && best > 0 && ' Mejoraste tu marca.'}
          </p>
          {onNext && <button className="btn btn--green" onClick={onNext}>{challenge ? 'Continuar' : 'Siguiente nivel'}</button>}
          {!challenge && <button
            className="btn btn--ghost"
            onClick={() => {
              setEq(start)
              setHistory([])
              setMessage('Toca una ficha para moverla.')
            }}
          >
            Repetir nivel
          </button>}
          {onExit && <button className="btn btn--ghost" onClick={onExit}>Ver niveles</button>}
        </div>
      ) : (
        <>
          <button className="btn" disabled={selected === null} onClick={() => selected !== null && apply({ type: 'cross', id: selected })}>
            {selected === null ? 'Pasar al otro lado' : `Pasar al otro lado ${sideOf(eq, selected) === 'left' ? '→' : '←'}`}
          </button>
          {canDivide !== null && (
            <button className="btn btn--yellow" onClick={() => apply({ type: 'divide' })}>
              ÷ Dividir ambos lados entre {`${canDivide}`.replace('-', '−')}
            </button>
          )}
          <div className="game-tools">
            <button
              className="btn btn--ghost"
              disabled={history.length === 0}
              onClick={() => {
                setEq(history[history.length - 1])
                setHistory(history.slice(0, -1))
                setSelected(null)
                setMessage('Deshiciste un movimiento.')
              }}
            >
              ↩ Deshacer
            </button>
            {!challenge && <button className="btn btn--ghost" onClick={hint}>💡 Pista</button>}
          </div>
          <p className="muted center">Para juntar dos fichas del mismo lado, toca una y luego la otra.</p>
        </>
      )}
    </section>
  )
}

// En un reto todos resuelven los mismos 4 niveles y gana quien junta más estrellas
export function UnknownChallenge({ levels, onFinish, onProgress, onItem }: { levels: number[]; onFinish: OnFinish; onProgress?: OnProgress; onItem?: OnItem }) {
  const [step, setStep] = useState(0)
  const [won, setWon] = useState(0)
  const total = levels.length * 3

  return (
    <Level
      key={step}
      index={levels[step]}
      best={0}
      challenge={`Puzle ${step + 1} de ${levels.length}`}
      onDone={(stars) => {
        setWon(won + stars)
        onItem?.(step, stars >= 2) // una estrella: dio muchas vueltas
        onProgress?.(won + stars, (step + 1) * 3, total)
        // El reto termina al resolver el último
        if (step + 1 === levels.length) onFinish(won + stars, total, (won + stars) * XP_PER_STAR)
      }}
      onNext={() => step + 1 < levels.length && setStep(step + 1)}
    />
  )
}

export default function UnknownPuzzlePage() {
  const record = useRecordGame()
  const [stars, setStars] = useState(loadStars)
  const [level, setLevel] = useState<number | null>(null)
  useMusic(level !== null ? 'calma' : null)

  function done(index: number, won: number) {
    if (won <= stars[index]) return
    const next = stars.map((s, i) => (i === index ? won : s))
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // sin almacenamiento: el avance dura solo esta visita
    }
    // Solo da XP por las estrellas nuevas; el resultado es el total del puzle
    record('juego:puzle-incognita', sum(next), LEVELS.length * 3, (won - stars[index]) * XP_PER_STAR)
    setStars(next)
  }

  if (level !== null) {
    return (
      <Level
        key={level}
        index={level}
        best={stars[level]}
        onDone={(s) => done(level, s)}
        onNext={level + 1 < LEVELS.length ? () => setLevel(level + 1) : undefined}
        onExit={() => setLevel(null)}
      />
    )
  }

  return (
    <section className="stack narrow">
      <div className="quiz-top">
        <Link to="/juegos" className="quiz-close" aria-label="Volver a juegos">✕</Link>
        <span className="badge">Juego de estrategia</span>
      </div>
      <div className="center stack">
        <Mascot size={110} />
        <h1>Puzle de la incógnita</h1>
        <p className="muted">Mueve las fichas hasta dejar sola a la x. ¡Con los menos movimientos posibles!</p>
      </div>
      <div className="card pg-rules">
        <strong>Cómo se juega</strong>
        <ol>
          <li>Toca una ficha y <b>pásala al otro lado</b> del =. Al cruzar, cambia de signo.</li>
          <li>Toca dos fichas parecidas del mismo lado para <b>juntarlas</b>: x con x, número con número.</li>
          <li>Cuando quede algo como 3x = 12, <b>divide</b> ambos lados.</li>
        </ol>
      </div>
      <Link to="/reto?juego=puzle-incognita" className="btn btn--yellow">⚔️ Retar a compañeros</Link>
      <p className="center"><strong>⭐ {sum(stars)} de {LEVELS.length * 3}</strong></p>
      <div className="ux-levels">
        {LEVELS.map((_, i) => {
          const open = i === 0 || stars[i - 1] > 0
          return (
            <button key={i} className="ux-level" disabled={!open} onClick={() => setLevel(i)} aria-label={open ? `Nivel ${i + 1}, ${stars[i]} de 3 estrellas` : `Nivel ${i + 1}, cerrado`}>
              <strong>{open ? i + 1 : '🔒'}</strong>
              <small>{'★'.repeat(stars[i])}{'☆'.repeat(3 - stars[i])}</small>
            </button>
          )
        })}
      </div>
    </section>
  )
}
