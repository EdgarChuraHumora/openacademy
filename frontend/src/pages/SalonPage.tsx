import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Mascot from '../components/brand/Mascot'
import { GROUP_GATES } from '../features/games/strategy/race'
import ChallengeGame, { gameTitle } from '../features/rooms/ChallengeGame'
import { studentColor } from '../features/rooms/round'
import { useAuth } from '../lib/auth'
import { confetti } from '../lib/confetti'
import { useRecordGame } from '../lib/results'
import { NAME_MAX } from '../lib/room'
import { isSalonCode, useSalonStudent, useWakeLock } from '../lib/salon'
import { setQuiet } from '../lib/sound'
import { usePublishedGames } from '../lib/userGames'

const NAME_KEY = 'oa-nombre-reto'

function savedName() {
  try {
    return localStorage.getItem(NAME_KEY) || null
  } catch {
    return null
  }
}

// Espera hasta la hora de salida que marcó el docente, para que todos empiecen juntos
function WaitForGo({ goAt, onGo }: { goAt: number; onGo: () => void }) {
  const [left, setLeft] = useState(() => goAt - performance.now())
  const go = useRef(onGo)
  go.current = onGo
  useEffect(() => {
    const t = setInterval(() => {
      const ms = goAt - performance.now()
      setLeft(ms)
      if (ms <= 0) {
        clearInterval(t)
        go.current()
      }
    }, 60)
    return () => clearInterval(t)
  }, [goAt])
  const n = Math.max(1, Math.ceil(left / 1000))
  return <div className="room-count"><strong key={n}>{n}</strong></div>
}

// /salon?sala=ABCDE: lo que ve cada alumno en su celular durante un reto del salón
export default function SalonPage() {
  const [params] = useSearchParams()
  const { profile } = useAuth()
  const record = useRecordGame()
  const teacherGames = usePublishedGames()
  const [name, setName] = useState(savedName) // null = todavía no lo escribió: se usa el del perfil
  const [code, setCode] = useState(() => (params.get('sala') ?? '').toUpperCase().slice(0, 5))
  const [order, setOrder] = useState<string[]>([])
  const [playingRound, setPlayingRound] = useState(0) // ronda que ya empezó
  const [mine, setMine] = useState<{ round: number; score: number; total: number } | null>(null) // mi resultado
  const goAt = useRef(0)
  const marks = useRef<string[]>([]) // cómo me fue en cada pregunta: cuenta el primer intento

  const { me, status, error, state, enter, leave, progress } = useSalonStudent(setOrder)
  const myName = name ?? profile?.display_name.slice(0, NAME_MAX) ?? ''
  useWakeLock(status === 'dentro')

  // Los celulares van en silencio: la música sale de la pantalla del docente
  useEffect(() => {
    setQuiet(true)
    return () => setQuiet(false)
  }, [])

  // La hora de salida se calcula una sola vez por ronda
  const seenRound = useRef(0)
  if (state?.phase === 'juego' && seenRound.current !== state.round) {
    seenRound.current = state.round
    marks.current = []
    goAt.current = performance.now() - state.elapsed
  }

  const finalPlace = state?.phase === 'final' ? state.order.indexOf(me) + 1 : 0
  const finalRound = state?.phase === 'final' ? state.round : 0
  useEffect(() => {
    if (finalRound && finalPlace >= 1 && finalPlace <= 3) confetti()
  }, [finalRound, finalPlace])

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!isSalonCode(code) || !myName.trim()) return
    try {
      localStorage.setItem(NAME_KEY, myName.trim())
    } catch {
      // sin almacenamiento: tendrá que escribir su nombre otra vez
    }
    enter(code, myName.trim())
  }

  if (status !== 'dentro' || !state) {
    return (
      <section className="stack narrow">
        <div className="quiz-top"><Link to="/juegos" className="quiz-close" aria-label="Volver a juegos">✕</Link></div>
        <div className="center stack">
          <Mascot size={110} mood="celebrate" />
          <h1>🏫 Reto del salón</h1>
          <p className="muted">Escribe tu nombre o apodo y mira la pantalla de tu docente.</p>
        </div>
        {error && <p className="auth__error" role="alert">{error}</p>}
        {status === 'entrando' ? (
          <p className="center"><strong>Entrando al salón…</strong></p>
        ) : (
          <form className="stack" onSubmit={submit}>
            <label className="field">
              Tu nombre o apodo
              <input value={myName} maxLength={NAME_MAX} placeholder="Ej. Ana" onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field">
              Código del salón (5 letras)
              <input className="salon-code-input" value={code} maxLength={5} placeholder="Ej. LLAMA" autoComplete="off" autoCapitalize="characters" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
            </label>
            <button className="btn btn--green" type="submit" disabled={!isSalonCode(code) || !myName.trim()}>Entrar al reto</button>
          </form>
        )}
      </section>
    )
  }

  const color = studentColor(Math.max(0, state.ids.indexOf(me)))
  const place = order.indexOf(me) + 1
  const header = (
    <div className="salon-me">
      <span className="room-dot" style={{ background: color }} />
      <strong>{myName}</strong>
      {/* El puesto solo se muestra si anima: entre los primeros */}
      {state.phase === 'juego' && place > 0 && place <= Math.max(3, order.length / 2) && <span className="badge">Vas {place}.º de {order.length}</span>}
      <button className="link-btn" onClick={() => window.confirm('¿Salir del reto del salón?') && leave()}>Salir</button>
    </div>
  )

  const done = mine?.round === state.round
  const marksText = () => Array.from(marks.current, (m) => m ?? '-').join('').slice(0, 100)
  if (state.phase === 'juego' && !done) {
    const finish = (score: number, total: number, xp: number) => {
      const ms = performance.now() - goAt.current
      setMine({ round: state.round, score, total })
      progress({ score, done: total, total, fin: true, ms, marks: marksText() }, true)
      if (total > 0) record(`juego:${state.game}`, score, total, xp)
    }
    return (
      <div className="stack room-play">
        {header}
        {playingRound !== state.round ? (
          <WaitForGo key={state.round} goAt={goAt.current} onGo={() => setPlayingRound(state.round)} />
        ) : (
          <ChallengeGame
            key={state.round}
            game={state.game}
            topic={state.topic}
            seed={state.seed}
            race={{ name: myName, color, rivals: () => [], onState: ({ score, done: gates }) => progress({ score, done: gates, total: GROUP_GATES, marks: marksText() }) }}
            raceCountdown={false}
            onRaceOver={(race) => finish(race.correct, race.gates, race.correct * 3 + 15)}
            onItem={(i, ok) => (marks.current[i] ??= ok ? '1' : '0')}
            onProgress={(score, hechos, total) => progress({ score, done: hechos, total, marks: marksText() })}
            onFinish={finish}
          />
        )}
      </div>
    )
  }

  return (
    <section className="stack narrow center result">
      {header}
      {state.phase === 'final' && finalPlace > 0 ? (
        <>
          <Mascot size={150} color={color} mood={finalPlace <= 3 ? 'celebrate' : 'happy'} />
          {finalPlace <= 3 ? (
            <h1>{['🥇', '🥈', '🥉'][finalPlace - 1]} ¡Puesto {finalPlace}!</h1>
          ) : finalPlace <= state.order.length / 2 ? (
            <h1>¡Muy bien! Puesto {finalPlace}</h1>
          ) : (
            <h1>{done ? '¡Buen esfuerzo!' : 'Se acabó el tiempo'}</h1>
          )}
          {done && mine && <p className="muted">Acertaste {mine.score} de {mine.total}</p>}
          <p><strong>No te vayas:</strong> puede empezar otro reto.</p>
        </>
      ) : state.phase === 'juego' ? (
        <>
          <Mascot size={150} color={color} mood="celebrate" />
          <h1>¡Terminaste!</h1>
          <p className="muted">{mine?.score} de {mine?.total} correctas</p>
          <p><strong>Mira la pantalla del salón:</strong> tus compañeros siguen jugando.</p>
        </>
      ) : (
        <>
          <Mascot size={150} color={color} />
          <h1>¡Ya estás dentro!</h1>
          <p className="muted">Este es tu Opi. Búscalo en la pantalla del salón.</p>
          <p>{state.phase === 'final' ? 'Entras en el siguiente reto.' : `Van a jugar: ${gameTitle(state.game, teacherGames)}`}</p>
        </>
      )}
    </section>
  )
}
