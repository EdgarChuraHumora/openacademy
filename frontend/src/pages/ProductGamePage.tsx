import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Mascot from '../components/brand/Mascot'
import {
  FACTORS,
  PRODUCTS,
  cellOf,
  computerFirstClip,
  computerMove,
  emptyBoard,
  factorPairs,
  legalMoves,
  winningLine,
  type Cell,
  type Clip,
  type Difficulty,
  type Move,
  type Player,
} from '../features/games/strategy/productGame'
import { celebrate } from '../lib/confetti'
import { useRecordGame } from '../lib/results'
import { play, useMusic } from '../lib/sound'

export const PRODUCT_GAME_ID = 'cuatro-en-linea'

type Opponent = 'pc' | 'friend'
type Phase = 'menu' | 'playing' | 'over'

interface Stats {
  marks: number // productos que marcó el jugador 1
  firstTry: number // de esos, cuántos encontró al primer toque
}

const XP_WIN = { facil: 30, dificil: 45 }
const XP_DRAW = 15
const XP_LOSS = 10
const XP_PER_FIRST_TRY = 2

export default function ProductGamePage() {
  const record = useRecordGame()
  const [phase, setPhase] = useState<Phase>('menu')
  const [opponent, setOpponent] = useState<Opponent>('pc')
  const [difficulty, setDifficulty] = useState<Difficulty>('facil')
  const [starter, setStarter] = useState<Player>(1)

  const [board, setBoard] = useState<Cell[]>(emptyBoard)
  const [clips, setClips] = useState<Record<Clip, number>>({ A: 0, B: 0 })
  const [turn, setTurn] = useState<Player>(1)
  const [selected, setSelected] = useState<Clip>('A')
  const [pending, setPending] = useState<{ move: Move; before: Record<Clip, number> } | null>(null)
  const [wrongCell, setWrongCell] = useState<number | null>(null)
  const [misses, setMisses] = useState(0)
  const [message, setMessage] = useState('')
  const [lastCell, setLastCell] = useState<number | null>(null)
  const [winner, setWinner] = useState<Player | 0 | null>(null) // 0 = empate
  const [line, setLine] = useState<number[]>([])
  const [stats, setStats] = useState<Stats>({ marks: 0, firstTry: 0 })
  const timer = useRef<number>(0)

  const names: Record<Player, string> = { 1: opponent === 'pc' ? 'Tú' : 'Jugador 1', 2: opponent === 'pc' ? 'Computadora' : 'Jugador 2' }
  const isPcTurn = phase === 'playing' && opponent === 'pc' && turn === 2
  const firstMove = clips.A === 0 // nadie ha puesto la ficha A todavía

  useEffect(() => () => clearTimeout(timer.current), [])
  useMusic(phase === 'playing' ? 'calma' : null)

  function start(first: Player = starter) {
    clearTimeout(timer.current)
    setBoard(emptyBoard())
    setClips({ A: 0, B: 0 })
    setTurn(first)
    setSelected('A')
    setPending(null)
    setWrongCell(null)
    setMisses(0)
    setLastCell(null)
    setWinner(null)
    setLine([])
    setStats({ marks: 0, firstTry: 0 })
    setMessage('')
    setPhase('playing')
  }

  // Termina la partida y guarda el resultado (solo contra la computadora)
  function finish(result: Player | 0, finalStats: Stats) {
    setWinner(result)
    celebrate(opponent === 'friend' || result === 1)
    setPhase('over')
    setStarter((s) => (s === 1 ? 2 : 1)) // la próxima partida empieza el otro
    if (opponent !== 'pc' || finalStats.marks === 0) return
    const base = result === 1 ? XP_WIN[difficulty] : result === 0 ? XP_DRAW : XP_LOSS
    const xp = Math.min(100, base + finalStats.firstTry * XP_PER_FIRST_TRY)
    record(`juego:${PRODUCT_GAME_ID}`, finalStats.firstTry, finalStats.marks, xp)
  }

  // Marca el producto y pasa el turno (o termina la partida)
  function mark(player: Player, move: Move, nextClips: Record<Clip, number>, nextStats: Stats) {
    const nextBoard = [...board]
    const cell = cellOf(move.product)
    nextBoard[cell] = player
    play(player === 2 && opponent === 'pc' ? 'place' : misses === 0 ? 'ok' : 'place')
    setBoard(nextBoard)
    setClips(nextClips)
    setLastCell(cell)
    setPending(null)
    setWrongCell(null)
    setMisses(0)
    setStats(nextStats)

    const won = winningLine(nextBoard, player)
    if (won) {
      setLine(won)
      finish(player, nextStats)
      return
    }
    const next: Player = player === 1 ? 2 : 1
    if (legalMoves(nextBoard, nextClips).length === 0) {
      finish(0, nextStats)
      return
    }
    setTurn(next)
    setSelected(nextClips.B === 0 ? 'B' : 'A')
  }

  // Turno de la computadora
  useEffect(() => {
    if (!isPcTurn) return
    timer.current = window.setTimeout(() => {
      if (firstMove) {
        const to = computerFirstClip()
        setClips({ A: to, B: 0 })
        setMessage(`La computadora puso la ficha A en el ${to}. Ahora coloca tú la ficha B.`)
        setTurn(1)
        setSelected('B')
        return
      }
      const move = computerMove(board, clips, 2, difficulty)
      if (!move) {
        finish(0, stats)
        return
      }
      const nextClips = { ...clips, [move.clip]: move.to }
      setMessage(`La computadora movió la ficha ${move.clip} al ${move.to}: ${nextClips.A} × ${nextClips.B} = ${move.product}.`)
      mark(2, move, nextClips, stats)
    }, 900)
    return () => clearTimeout(timer.current)
    // Solo cuando le toca; las demás variables ya están al día en ese momento
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPcTurn, firstMove])

  // El jugador toca un número de la fila de factores
  function chooseFactor(to: number) {
    if (phase !== 'playing' || isPcTurn) return
    const base = pending ? pending.before : clips

    if (base.A === 0) {
      // Primera jugada de la partida: solo se coloca la ficha A
      setClips({ A: to, B: 0 })
      setMessage(
        opponent === 'pc'
          ? `Pusiste la ficha A en el ${to}. Ahora la computadora coloca la ficha B.`
          : `${names[turn]} puso la ficha A en el ${to}. ${names[turn === 1 ? 2 : 1]}: coloca la ficha B.`,
      )
      setTurn(turn === 1 ? 2 : 1)
      setSelected('B')
      return
    }

    const clip: Clip = base.B === 0 ? 'B' : selected
    const move = legalMoves(board, base).find((m) => m.clip === clip && m.to === to)
    if (!move) {
      if (base[clip] === to) setMessage(`La ficha ${clip} ya está en el ${to}. Muévela a otro número.`)
      else setMessage(`${to} × ${base[clip === 'A' ? 'B' : 'A']} = ${to * base[clip === 'A' ? 'B' : 'A']}, y ese producto ya está marcado. Elige otro número.`)
      return
    }
    play('whoosh')
    setClips({ ...base, [clip]: to })
    setPending({ move, before: base })
    setWrongCell(null)
    setMessage('')
  }

  // El jugador toca una casilla del tablero para marcar el producto
  function chooseCell(index: number) {
    if (phase !== 'playing' || isPcTurn || !pending) return
    const { move } = pending
    if (index === cellOf(move.product)) {
      // Los aciertos se cuentan para el jugador 1 (el dueño de la cuenta)
      const nextStats = turn === 1 ? { marks: stats.marks + 1, firstTry: stats.firstTry + (misses === 0 ? 1 : 0) } : stats
      setMessage(misses === 0 ? '¡Bien! A la primera.' : '¡Ahí está!')
      mark(turn, move, clips, nextStats)
      return
    }
    play('wrong')
    setMisses((n) => n + 1)
    setWrongCell(index)
    window.setTimeout(() => setWrongCell(null), 400)
    setMessage(board[index] === 0 ? `Esa casilla es ${PRODUCTS[index]}. Vuelve a multiplicar ${clips.A} × ${clips.B}.` : 'Esa casilla ya está marcada.')
  }

  function undoMove() {
    if (!pending) return
    setClips(pending.before)
    setPending(null)
    setMisses(0)
    setMessage('')
  }

  if (phase === 'menu') {
    return (
      <section className="stack narrow">
        <div className="quiz-top">
          <Link to="/juegos" className="quiz-close" aria-label="Volver a juegos">✕</Link>
          <span className="badge">Juego de estrategia</span>
        </div>
        <div className="center stack">
          <Mascot size={110} />
          <h1>Cuatro en línea de productos</h1>
          <p className="muted">Multiplica, piensa tu jugada y marca 4 casillas seguidas antes que tu rival.</p>
        </div>

        <div className="card pg-rules">
          <strong>Cómo se juega</strong>
          <ol>
            <li>Abajo hay una fila del 1 al 9 con dos fichas, <b>A</b> y <b>B</b>.</li>
            <li>En tu turno mueves <b>una</b> de las fichas a otro número.</li>
            <li>Multiplicas los números donde están A y B, y tocas ese producto en el tablero.</li>
            <li>Gana quien marque <b>4 casillas seguidas</b>: en fila, columna o diagonal.</li>
          </ol>
          <p className="muted">Ojo: al mover una ficha también le dejas un número a tu rival. ¡Piensa qué productos le das!</p>
        </div>

        <div className="card">
          <strong>¿Contra quién?</strong>
          <div className="filters">
            <button className={`filter ${opponent === 'pc' ? 'filter--active' : ''}`} onClick={() => setOpponent('pc')}>🤖 Computadora</button>
            <button className={`filter ${opponent === 'friend' ? 'filter--active' : ''}`} onClick={() => setOpponent('friend')}>👥 Dos en este celular</button>
          </div>
          {opponent === 'pc' && (
            <>
              <strong>Dificultad</strong>
              <div className="filters">
                <button className={`filter ${difficulty === 'facil' ? 'filter--active' : ''}`} onClick={() => setDifficulty('facil')}>Fácil</button>
                <button className={`filter ${difficulty === 'dificil' ? 'filter--active' : ''}`} onClick={() => setDifficulty('dificil')}>Difícil</button>
              </div>
            </>
          )}
          {opponent === 'friend' && <p className="muted">Juegan los dos en el mismo celular o computadora, por turnos.</p>}
        </div>

        <button className="btn btn--green" onClick={() => start(1)}>▶ ¡Jugar!</button>
        <Link to="/reto?juego=cuatro-en-linea" className="btn btn--yellow">⚔️ Retar a un compañero a distancia</Link>
      </section>
    )
  }

  const clipToMove: Clip = clips.B === 0 ? 'B' : selected
  const baseClips = pending ? pending.before : clips
  const canMoveTo = (n: number) =>
    firstMove || legalMoves(board, baseClips).some((m) => m.clip === clipToMove && m.to === n)
  const humanTurn = phase === 'playing' && !isPcTurn
  const correctCell = pending ? cellOf(pending.move.product) : -1

  let prompt = ''
  if (phase === 'playing') {
    if (isPcTurn) prompt = 'La computadora está pensando…'
    else if (firstMove) prompt = `${names[turn]}: elige un número para poner la ficha A.`
    else if (pending) prompt = `${names[turn]}: ¿cuánto es ${clips.A} × ${clips.B}? Tócalo en el tablero.`
    else if (clips.B === 0) prompt = `${names[turn]}: elige un número para poner la ficha B.`
    else prompt = `${names[turn]}: elige qué ficha mover y a qué número.`
  }

  const xpWon =
    opponent === 'pc' && winner !== null && stats.marks > 0
      ? Math.min(100, (winner === 1 ? XP_WIN[difficulty] : winner === 0 ? XP_DRAW : XP_LOSS) + stats.firstTry * XP_PER_FIRST_TRY)
      : 0

  return (
    <section className="stack narrow pg">
      <div className="quiz-top">
        <Link to="/juegos" className="quiz-close" aria-label="Salir del juego">✕</Link>
        <div className="pg-players">
          <span className={`pg-player pg-player--1 ${phase === 'playing' && turn === 1 ? 'pg-player--turn' : ''}`}>{names[1]}</span>
          <span className={`pg-player pg-player--2 ${phase === 'playing' && turn === 2 ? 'pg-player--turn' : ''}`}>{names[2]}</span>
        </div>
      </div>

      {phase === 'playing' && <p className="pg-prompt">{prompt}</p>}
      {message && <p className="pg-message muted">{message}</p>}

      <div className="pg-board" role="grid" aria-label="Tablero de productos">
        {PRODUCTS.map((p, i) => {
          const owner = board[i]
          const classes = ['pg-cell']
          if (owner) classes.push(`pg-cell--p${owner}`)
          if (i === lastCell) classes.push('pg-cell--last')
          if (line.includes(i)) classes.push('pg-cell--win')
          if (i === wrongCell) classes.push('pg-cell--wrong')
          if (misses >= 2 && i === correctCell) classes.push('pg-cell--hint')
          return (
            <button
              key={p}
              className={classes.join(' ')}
              onClick={() => chooseCell(i)}
              disabled={!humanTurn || !pending}
              aria-label={`${p}${owner ? `, marcado por ${names[owner]}` : ''}`}
            >
              {p}
            </button>
          )
        })}
      </div>

      {phase === 'playing' && (
        <>
          {!firstMove && clips.B !== 0 && !pending && humanTurn && (
            <div className="pg-clip-choice">
              {(['A', 'B'] as Clip[]).map((c) => (
                <button key={c} className={`filter ${selected === c ? 'filter--active' : ''}`} onClick={() => setSelected(c)}>
                  Mover ficha {c} (está en {clips[c]})
                </button>
              ))}
            </div>
          )}

          <div className="pg-factors" aria-label="Fila de factores">
            {FACTORS.map((n) => (
              <div key={n} className="pg-factor">
                <div className="pg-tags">
                  {clips.A === n && <span className="pg-tag pg-tag--a">A</span>}
                  {clips.B === n && <span className="pg-tag pg-tag--b">B</span>}
                </div>
                <button
                  className="pg-number"
                  onClick={() => chooseFactor(n)}
                  disabled={!humanTurn || !!pending || !canMoveTo(n)}
                >
                  {n}
                </button>
              </div>
            ))}
          </div>

          {pending && humanTurn && (
            <button className="btn btn--ghost" onClick={undoMove}>Cambiar mi jugada</button>
          )}
          {misses >= 2 && pending && (
            <p className="muted center">Pista: la casilla correcta está brillando. {pending.move.product} = {factorPairs(pending.move.product).map(([a, b]) => `${a} × ${b}`).join(' = ')}</p>
          )}
        </>
      )}

      {phase === 'over' && (
        <div className="stack center result">
          <Mascot size={110} mood={winner === 2 && opponent === 'pc' ? 'sad' : 'celebrate'} />
          <h1>
            {winner === 0
              ? '¡Empate!'
              : opponent === 'pc'
                ? winner === 1
                  ? '¡Ganaste!'
                  : 'Ganó la computadora'
                : `¡Ganó ${names[winner as Player]}!`}
          </h1>
          {winner === 0 && <p className="muted">Ya no quedan productos libres para marcar.</p>}
          {opponent === 'pc' && (
            <div className="result__stats">
              <div><strong>{stats.firstTry}/{stats.marks}</strong><span>productos a la primera</span></div>
              <div><strong>+{xpWon}</strong><span>XP</span></div>
            </div>
          )}
          <button className="btn" onClick={() => start()}>Jugar otra vez</button>
          <button className="btn btn--ghost" onClick={() => setPhase('menu')}>Cambiar modo</button>
          <Link to="/juegos" className="btn btn--ghost">Volver a juegos</Link>
        </div>
      )}
    </section>
  )
}
