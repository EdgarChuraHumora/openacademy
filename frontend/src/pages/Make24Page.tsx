import { useState } from 'react'
import { Link } from 'react-router-dom'
import Mascot from '../components/brand/Mascot'
import { OPS, ROUND_LEVELS, apply, frac, isTarget, makeRound, nextStep, show, type Frac, type Op } from '../features/games/strategy/make24'
import { useRecordGame } from '../lib/results'

const XP_SOLVED = 10
const XP_WITH_HINT = 4
const levelLabel = { 1: 'Fácil', 2: 'Medio', 3: 'Difícil' }

type Slot = Frac | null

export default function Make24Page() {
  const record = useRecordGame()
  const [round, setRound] = useState<number[][] | null>(null) // null = pantalla de inicio
  const [current, setCurrent] = useState(0)
  const [slots, setSlots] = useState<Slot[]>([])
  const [history, setHistory] = useState<{ slots: Slot[]; line: string }[]>([])
  const [first, setFirst] = useState<number | null>(null)
  const [op, setOp] = useState<Op | null>(null)
  const [message, setMessage] = useState('')
  const [hinted, setHinted] = useState(false)
  const [score, setScore] = useState({ solved: 0, clean: 0, xp: 0 })
  const [solvedNow, setSolvedNow] = useState(false)
  const [over, setOver] = useState(false)

  function load(puzzles: number[][], index: number) {
    setCurrent(index)
    setSlots(puzzles[index].map((n) => frac(n)))
    setHistory([])
    setFirst(null)
    setOp(null)
    setMessage('')
    setHinted(false)
    setSolvedNow(false)
  }

  function start() {
    const puzzles = makeRound()
    setRound(puzzles)
    setScore({ solved: 0, clean: 0, xp: 0 })
    setOver(false)
    load(puzzles, 0)
  }

  if (!round) {
    return (
      <section className="stack narrow">
        <div className="quiz-top">
          <Link to="/juegos" className="quiz-close" aria-label="Volver a juegos">✕</Link>
          <span className="badge">Juego de estrategia</span>
        </div>
        <div className="center stack">
          <Mascot size={110} />
          <h1>Reto 24</h1>
          <p className="muted">Cuatro números, cuatro operaciones y una sola meta: llegar a 24.</p>
        </div>
        <div className="card pg-rules">
          <strong>Cómo se juega</strong>
          <ol>
            <li>Toca un número, una operación y otro número: se juntan en uno solo.</li>
            <li>Sigue juntando hasta que quede <b>un solo número</b>.</li>
            <li>Tienes que usar <b>los cuatro</b>, y el último debe ser <b>24</b>.</li>
          </ol>
          <p className="muted">Ejemplo con 2, 3, 4 y 1: 2 × 3 = 6, luego 6 × 4 = 24, y 24 × 1 = 24.</p>
        </div>
        <button className="btn btn--green" onClick={start}>¡Jugar 5 retos!</button>
      </section>
    )
  }

  const total = round.length

  if (over) {
    return (
      <section className="stack narrow center result">
        <Mascot size={140} mood={score.solved >= 3 ? 'celebrate' : 'sad'} />
        <h1>{score.solved === total ? '¡Los resolviste todos!' : score.solved >= 3 ? '¡Muy bien!' : '¡Sigue intentando!'}</h1>
        <div className="result__stats">
          <div><strong>{score.solved}/{total}</strong><span>retos resueltos</span></div>
          <div><strong>+{score.xp}</strong><span>XP</span></div>
        </div>
        <button className="btn" onClick={start}>Jugar otra vez</button>
        <Link to="/juegos" className="btn btn--ghost">Volver a juegos</Link>
      </section>
    )
  }

  const left = slots.filter((s): s is Frac => s !== null)

  function tapNumber(i: number) {
    if (solvedNow || slots[i] === null) return
    if (first === null || op === null || first === i) {
      setFirst(first === i ? null : i)
      setOp(null)
      return
    }
    const a = slots[first] as Frac
    const b = slots[i] as Frac
    const r = apply(a, op, b)
    if (!r) {
      setMessage('No se puede dividir entre 0.')
      return
    }
    const next = [...slots]
    next[first] = null
    next[i] = r
    setHistory([...history, { slots, line: `${show(a)} ${op} ${b.n < 0 ? `(${show(b)})` : show(b)} = ${show(r)}` }])
    setSlots(next)
    setOp(null)
    setMessage('')
    if (next.filter((s) => s !== null).length > 1) {
      setFirst(i)
      return
    }
    setFirst(null)
    if (isTarget(r)) {
      setSolvedNow(true)
      const gained = hinted ? XP_WITH_HINT : XP_SOLVED
      setScore((s) => ({ solved: s.solved + 1, clean: s.clean + (hinted ? 0 : 1), xp: s.xp + gained }))
      setMessage(`¡24! +${gained} XP`)
    } else {
      setMessage(`Quedó ${show(r)}, no 24. Deshaz un paso y prueba otro camino.`)
    }
  }

  function undo() {
    const last = history[history.length - 1]
    if (!last || solvedNow) return
    setSlots(last.slots)
    setHistory(history.slice(0, -1))
    setFirst(null)
    setOp(null)
    setMessage('')
  }

  function hint() {
    const step = nextStep(left)
    if (!step) {
      setMessage('Desde aquí ya no se llega a 24. Deshaz un paso.')
      return
    }
    setHinted(true)
    setMessage(`💡 Prueba con ${show(left[step.i])} ${step.op} ${show(left[step.j])}.`)
  }

  function next() {
    if (!round) return
    if (current + 1 < total) {
      load(round, current + 1)
      return
    }
    setOver(true)
    if (score.solved > 0) record('juego:reto-24', score.solved, total, score.xp)
  }

  return (
    <section className="stack narrow">
      <div className="quiz-top">
        <Link to="/juegos" className="quiz-close" aria-label="Salir del juego">✕</Link>
        <div className="progress"><div className="progress__bar" style={{ width: `${(current / total) * 100}%` }} /></div>
        <span className="quiz-count">{current + 1}/{total}</span>
      </div>
      <p className="center"><span className="badge">{levelLabel[ROUND_LEVELS[current]]}</span></p>
      <h1 className="center m24-goal">Llega a <span>24</span></h1>

      <div className="m24-board">
        {slots.map((s, i) =>
          s === null ? (
            <span key={i} className="m24-tile m24-tile--empty" aria-hidden="true" />
          ) : (
            <button
              key={i}
              className={`m24-tile ${first === i ? 'm24-tile--on' : ''} ${solvedNow ? 'm24-tile--win' : ''}`}
              aria-pressed={first === i}
              onClick={() => tapNumber(i)}
            >
              {show(s)}
            </button>
          ),
        )}
      </div>

      <div className="m24-ops">
        {OPS.map((o) => (
          <button key={o} className={`m24-op ${op === o ? 'm24-op--on' : ''}`} disabled={first === null || solvedNow || left.length < 2} aria-pressed={op === o} onClick={() => setOp(o)}>
            {o}
          </button>
        ))}
      </div>

      <p className="pg-message" role="status">
        {message || (first === null ? 'Toca un número para empezar.' : op === null ? 'Ahora elige una operación.' : 'Toca el otro número.')}
      </p>
      {history.length > 0 && (
        <ol className="m24-steps">{history.map((h, i) => <li key={i}>{h.line}</li>)}</ol>
      )}

      {solvedNow ? (
        <button className="btn btn--green" onClick={next}>{current + 1 < total ? 'Siguiente reto' : 'Ver resultado'}</button>
      ) : (
        <>
          <div className="game-tools">
            <button className="btn btn--ghost" disabled={history.length === 0} onClick={undo}>↩ Deshacer</button>
            <button className="btn btn--ghost" disabled={left.length < 2} onClick={hint}>💡 Pista</button>
          </div>
          <button className="link-btn center" onClick={next}>Saltar este reto</button>
        </>
      )}
    </section>
  )
}
