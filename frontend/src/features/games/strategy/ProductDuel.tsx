import { useEffect, useRef, useState } from 'react'
import { play } from '../../../lib/sound'
import { FACTORS, PRODUCTS, cellOf, legalMoves, replay, type Clip, type Move, type OnlineMove, type Player } from './productGame'

interface ProductDuelProps {
  me: Player // el jugador 1 empieza
  names: Record<Player, string>
  moves: OnlineMove[]
  onMove: (moves: OnlineMove[]) => void
  onOver: (winner: Player | 0, firstTry: number, marks: number) => void
}

// Cuatro en línea de productos entre dos personas, cada una en su celular
export default function ProductDuel({ me, names, moves, onMove, onOver }: ProductDuelProps) {
  const match = replay(moves)
  const [selected, setSelected] = useState<Clip>('A')
  const [pending, setPending] = useState<Move | null>(null)
  const [misses, setMisses] = useState(0)
  const [wrongCell, setWrongCell] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const stats = useRef({ marks: 0, firstTry: 0 })
  const over = useRef(false)
  const finish = useRef(onOver)
  finish.current = onOver

  // Cuando llega la jugada del rival
  const count = moves.length
  const seen = useRef(count)
  const mine = match?.turn === me
  useEffect(() => {
    if (count > seen.current && mine) play('place')
    seen.current = count
  }, [count, mine])

  const winner = match?.winner ?? null
  useEffect(() => {
    if (winner === null || over.current) return
    over.current = true
    // Un momento para ver la línea ganadora antes del resultado
    const t = window.setTimeout(() => finish.current(winner, stats.current.firstTry, stats.current.marks), 1800)
    return () => {
      clearTimeout(t)
      over.current = false
    }
  }, [winner])

  if (!match) return <p className="center">La partida se desordenó. Empiecen otra desde la sala.</p>

  const myTurn = match.turn === me && winner === null
  const placingA = match.clips.A === 0
  const clip: Clip = placingA ? 'A' : match.clips.B === 0 ? 'B' : selected
  const clips = pending ? { ...match.clips, [pending.clip]: pending.to } : match.clips
  const options = placingA ? [] : legalMoves(match.board, match.clips).filter((m) => m.clip === clip)
  const canMoveTo = (n: number) => placingA || options.some((m) => m.to === n)

  function chooseFactor(n: number) {
    if (!myTurn) return
    if (placingA) {
      play('place')
      onMove([...moves, { clip: 'A', to: n }])
      return
    }
    const move = options.find((m) => m.to === n)
    if (!move) return
    play('whoosh')
    setPending(move)
    setMessage('')
  }

  function chooseCell(i: number) {
    if (!myTurn || !pending) return
    if (i !== cellOf(pending.product)) {
      play('wrong')
      setMisses(misses + 1)
      setWrongCell(i)
      window.setTimeout(() => setWrongCell(null), 400)
      setMessage(`Vuelve a multiplicar ${clips.A} × ${clips.B}.`)
      return
    }
    stats.current = { marks: stats.current.marks + 1, firstTry: stats.current.firstTry + (misses === 0 ? 1 : 0) }
    play('ok', misses === 0 ? 3 : 0)
    onMove([...moves, { clip: pending.clip, to: pending.to }])
    setPending(null)
    setMisses(0)
    setMessage('')
  }

  let prompt = `Le toca a ${names[match.turn]}…`
  if (winner !== null) prompt = winner === 0 ? '¡Empate!' : winner === me ? '¡Hiciste cuatro en línea!' : `${names[winner]} hizo cuatro en línea`
  else if (myTurn) {
    if (placingA) prompt = 'Elige un número para poner la ficha A.'
    else if (pending) prompt = `¿Cuánto es ${clips.A} × ${clips.B}? Tócalo en el tablero.`
    else if (match.clips.B === 0) prompt = 'Elige un número para poner la ficha B.'
    else prompt = 'Tu turno: elige qué ficha mover y a qué número.'
  }

  return (
    <section className="stack narrow pg">
      <div className="pg-players">
        {([1, 2] as Player[]).map((p) => (
          <span key={p} className={`pg-player pg-player--${p} ${match.turn === p && winner === null ? 'pg-player--turn' : ''}`}>
            {names[p]}{p === me && ' (tú)'}
          </span>
        ))}
      </div>
      <p className="pg-prompt" role="status">{prompt}</p>
      {message && <p className="pg-message muted">{message}</p>}

      <div className="pg-board" role="grid" aria-label="Tablero de productos">
        {PRODUCTS.map((p, i) => {
          const owner = match.board[i]
          const classes = ['pg-cell']
          if (owner) classes.push(`pg-cell--p${owner}`)
          if (i === match.last) classes.push('pg-cell--last')
          if (match.line.includes(i)) classes.push('pg-cell--win')
          if (i === wrongCell) classes.push('pg-cell--wrong')
          if (misses >= 2 && pending && i === cellOf(pending.product)) classes.push('pg-cell--hint')
          return (
            <button key={p} className={classes.join(' ')} disabled={!myTurn || !pending} onClick={() => chooseCell(i)} aria-label={`${p}${owner ? `, marcado por ${names[owner]}` : ''}`}>
              {p}
            </button>
          )
        })}
      </div>

      {myTurn && !placingA && match.clips.B !== 0 && !pending && (
        <div className="pg-clip-choice">
          {(['A', 'B'] as Clip[]).map((c) => (
            <button key={c} className={`filter ${selected === c ? 'filter--active' : ''}`} onClick={() => setSelected(c)}>
              Mover ficha {c} (está en {match.clips[c]})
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
            <button className="pg-number" disabled={!myTurn || !!pending || !canMoveTo(n)} onClick={() => chooseFactor(n)}>{n}</button>
          </div>
        ))}
      </div>
      {pending && myTurn && (
        <button className="btn btn--ghost" onClick={() => { setPending(null); setMisses(0); setMessage('') }}>Cambiar mi jugada</button>
      )}
    </section>
  )
}
