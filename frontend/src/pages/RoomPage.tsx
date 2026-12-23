import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Mascot from '../components/brand/Mascot'
import { games } from '../features/games/catalog'
import { strategyGames } from '../features/games/strategy/list'
import { makeRound } from '../features/games/strategy/make24'
import ProductDuel from '../features/games/strategy/ProductDuel'
import { replay, type OnlineMove, type Player as Side } from '../features/games/strategy/productGame'
import { GROUP_GATES, mix, seeded, topicLabel, type Topic } from '../features/games/strategy/race'
import RaceTrack, { type Rival } from '../features/games/strategy/RaceTrack'
import { LEVELS } from '../features/games/strategy/unknown'
import TemplateGame from '../features/games/TemplateGame'
import { DUEL, MAKE24, PLAYER_COLORS, PUZZLE, RACE, emptyStanding, formatMs, rank, toRoundPlayers, type Round, type Standing } from '../features/rooms/round'
import { useAuth } from '../lib/auth'
import { celebrate } from '../lib/confetti'
import { useRecordGame } from '../lib/results'
import { MAX_PLAYERS, NAME_MAX, isRoomCode, num, roomUrl, str, useRoom } from '../lib/room'
import { play, useMusic } from '../lib/sound'
import { fetchGame, usePublishedGames, type UserGame } from '../lib/userGames'
import { Make24Game } from './Make24Page'
import { UnknownChallenge } from './UnknownPuzzlePage'

const NAME_KEY = 'oa-nombre-reto'
const medals = ['🥇', '🥈', '🥉']
const isTopic = (t: string): t is Topic => t in topicLabel

function savedName() {
  try {
    return localStorage.getItem(NAME_KEY) || null
  } catch {
    return null
  }
}

// Los rivales que ve la carrera: se guardan fuera del estado para no redibujar toda la pantalla
type RivalMap = Map<string, Rival>

// Cuenta regresiva para que todos empiecen a la vez (la carrera tiene la suya)
function Countdown({ onGo }: { onGo: () => void }) {
  const [n, setN] = useState(3)
  const go = useRef(onGo)
  go.current = onGo
  useEffect(() => {
    play('count')
    const t = window.setTimeout(() => {
      if (n > 1) return setN(n - 1)
      play('go')
      go.current()
    }, 800)
    return () => clearTimeout(t)
  }, [n])
  return <div className="room-count"><strong key={n}>{n}</strong></div>
}

// Juegos de plantilla (de OpenAcademy o creados por docentes): se cargan por su id
function useGameById(id: string) {
  const builtIn = games.find((g) => g.id === id)
  const own = strategyGames.some((g) => g.id === id)
  const [loaded, setLoaded] = useState<{ id: string; game: UserGame | null } | null>(null)
  useEffect(() => {
    if (!id || builtIn || own) return
    let active = true
    fetchGame(id).then((game) => active && setLoaded({ id, game }))
    return () => {
      active = false
    }
  }, [id, builtIn, own])
  return builtIn ?? (loaded?.id === id ? loaded.game : undefined)
}

export default function RoomPage() {
  const [params, setParams] = useSearchParams()
  const { profile } = useAuth()
  const record = useRecordGame()
  const teacherGames = usePublishedGames()

  const [name, setName] = useState(savedName) // null = todavía no lo escribió: se usa el del perfil
  const [typed, setTyped] = useState(() => (params.get('sala') ?? '').toUpperCase().slice(0, 4))
  const [game, setGame] = useState(params.get('juego') ?? RACE)
  const [topic, setTopic] = useState<string>('tablas')
  const [wins, setWins] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false) // hay una ronda en curso y yo no estoy en ella
  const [round, setRound] = useState<Round | null>(null)
  const [view, setView] = useState<'sala' | 'juego' | 'final'>('sala')
  const [started, setStarted] = useState(false)
  const [standings, setStandings] = useState<Record<string, Standing>>({})
  const [moves, setMoves] = useState<OnlineMove[]>([])
  const [copied, setCopied] = useState(false)
  const rivals = useRef<RivalMap>(new Map())
  const goAt = useRef(0)
  const now = useRef({ round, moves, me: '' })

  const room = useRoom((event, p) => {
    if (event === 'sala') {
      setGame(str(p.game, 80))
      setTopic(str(p.topic, 20))
      setBusy(p.playing === true)
      const w = (p.wins ?? {}) as Record<string, unknown>
      setWins(Object.fromEntries(Object.entries(w).slice(0, 50).map(([k, v]) => [k, num(v, 0, 999)])))
    } else if (event === 'empezar') {
      const list = Array.isArray(p.players) ? p.players.slice(0, MAX_PLAYERS) : []
      const players = list.map((x, i) => ({ id: str(x?.id, 40), name: str(x?.name, NAME_MAX) || 'Jugador', color: PLAYER_COLORS[i] }))
      if (players.some((x) => x.id === now.current.me)) begin({ id: num(p.round, 0, 1e15), seed: num(p.seed, 0, 4294967295), game: str(p.game, 80), topic: str(p.topic, 20), players })
      else setBusy(true)
    } else {
      const r = now.current.round
      const from = str(p.from, 40)
      if (!r || p.round !== r.id || from === now.current.me || !r.players.some((x) => x.id === from)) return
      if (event === 'avance') {
        const s: Standing = { score: num(p.score, 0, 999), done: num(p.done, 0, 999), total: num(p.total, 0, 999), fin: p.fin === true, ms: num(p.ms, 0, 3_600_000), prog: num(p.prog, 0, 100) }
        setStandings((all) => (all[from]?.fin ? all : { ...all, [from]: s }))
        const rival = rivals.current.get(from)
        if (rival) Object.assign(rival, { prog: s.prog, speed: num(p.speed, 0, 2), lane: num(p.lane, 0, 2, 1), at: performance.now(), done: s.fin })
      } else if (event === 'jugada' && Array.isArray(p.moves)) {
        const list = p.moves.slice(0, 40).map((m): OnlineMove => ({ clip: m?.clip === 'B' ? 'B' : 'A', to: num(m?.to, 1, 9) }))
        if (list.length > now.current.moves.length && replay(list)) setMoves(list)
      }
    }
  })
  const { me, players, status, code, send } = room
  now.current = { round, moves, me }

  const host = players[0]
  const isHost = host?.id === me
  const strategy = strategyGames.find((g) => g.id === game)
  const playingGame = useGameById(round?.game ?? '')
  const chosenTitle = strategy?.title ?? [...games, ...teacherGames].find((g) => g.id === game)?.title ?? 'Juego'
  const present = useMemo(() => new Set(players.map((p) => p.id)), [players])

  // Retos con números al azar: se arman una sola vez por ronda, iguales para todos
  const numbers24 = useMemo(() => (round?.game === MAKE24 ? makeRound(seeded(round.seed)) : []), [round])
  const puzzleLevels = useMemo(
    // Cuatro niveles distintos, del más fácil al más difícil
    () => (round?.game === PUZZLE ? mix(LEVELS.map((_, i) => i).slice(2), seeded(round.seed)).slice(0, 4).sort((a, b) => a - b) : []),
    [round],
  )

  const myName = name ?? profile?.display_name.slice(0, NAME_MAX) ?? ''

  useMusic(status === 'dentro' && view === 'juego' && started && round?.game !== RACE ? 'calma' : null)

  // ---------- Entrar ----------
  function enter(existing?: string) {
    try {
      localStorage.setItem(NAME_KEY, myName.trim())
    } catch {
      // sin almacenamiento: tendrá que escribir su nombre otra vez
    }
    room.enter(myName, existing)
  }

  function join(e: FormEvent) {
    e.preventDefault()
    if (isRoomCode(typed)) enter(typed)
  }

  function exit() {
    room.leave()
    setRound(null)
    setView('sala')
    setWins({})
    setBusy(false)
    setParams({}, { replace: true })
  }

  // Quien dirige la sala cuenta a los demás qué juego eligió (también a los que recién llegan)
  const count = players.length
  const playing = round !== null && view === 'juego'
  useEffect(() => {
    if (status === 'dentro' && isHost) send('sala', { game, topic, wins, playing })
  }, [status, isHost, game, topic, wins, playing, count, send])

  // Sonido al entrar alguien
  const lastCount = useRef(0)
  useEffect(() => {
    if (status === 'dentro' && count > lastCount.current && lastCount.current > 0) play('enter')
    lastCount.current = count
  }, [status, count])

  // ---------- Ronda ----------
  function begin(r: Round) {
    rivals.current = new Map(
      r.players.filter((p) => p.id !== now.current.me).map((p) => [p.id, { id: p.id, name: p.name, color: p.color, prog: 0.15, speed: 0, at: performance.now(), lane: 1, done: false }]),
    )
    setRound(r)
    setStandings({})
    setMoves([])
    setStarted(false)
    setBusy(false)
    setView('juego')
  }

  function start() {
    const r: Round = { id: Date.now(), seed: Math.floor(Math.random() * 4294967295), game, topic, players: toRoundPlayers(players.slice(0, MAX_PLAYERS)) }
    send('empezar', { round: r.id, seed: r.seed, game, topic, players: r.players.map(({ id, name: n }) => ({ id, name: n })) })
    begin(r)
  }

  function report(s: Partial<Standing>, extra: Record<string, number> = {}) {
    if (!round) return
    const mine = { ...(standings[me] ?? emptyStanding), ...s }
    setStandings((all) => ({ ...all, [me]: { ...(all[me] ?? emptyStanding), ...s } }))
    send('avance', { from: me, round: round.id, ...mine, ...extra })
  }

  // Al terminar mi parte: aviso a los demás, guardo mi resultado y paso a la tabla
  function finish(score: number, total: number, xp: number, ms = performance.now() - goAt.current) {
    if (!round || standings[me]?.fin) return
    report({ score, done: total, total, fin: true, ms, prog: total })
    if (total > 0) record(`juego:${round.game}`, score, total, xp)
    if (round.game === RACE) {
      const ahead = Object.entries(standings).some(([id, s]) => id !== me && s.fin && s.ms < ms)
      if (ahead) play('life')
      else celebrate(true)
    } else if (round.game !== DUEL) play('life')
    setView('final')
  }

  // La ronda acaba cuando terminaron todos los que siguen en la sala
  const table = round ? rank(round, standings) : []
  const allDone = round !== null && round.players.every((p) => standings[p.id]?.fin || !present.has(p.id)) && Boolean(standings[me]?.fin)
  const closed = useRef(0)
  useEffect(() => {
    if (!round || !allDone || closed.current === round.id) return
    closed.current = round.id
    const best = rank(round, standings)[0]
    if (round.game !== RACE && round.game !== DUEL) {
      if (best.player.id === me) celebrate(true)
      else play('star')
    }
    // En el duelo, 2 puntos es victoria y 1 es empate
    if (isHost && best.s.score > (round.game === DUEL ? 1 : 0)) setWins((w) => ({ ...w, [best.player.id]: (w[best.player.id] ?? 0) + 1 }))
  }, [round, allDone, standings, me, isHost])

  // Duelo: si el rival vuelve a conectarse, le reenvío la partida; si se fue, gano
  const isDuel = round?.game === DUEL && view === 'juego'
  const rivalId = round?.players.find((p) => p.id !== me)?.id ?? ''
  const rivalHere = present.has(rivalId)
  useEffect(() => {
    if (isDuel && rivalHere && now.current.moves.length > 0) send('jugada', { from: me, round: now.current.round?.id, moves: now.current.moves })
  }, [isDuel, rivalHere, me, send])

  // ---------- Pantallas ----------
  if (status !== 'dentro') {
    const invited = isRoomCode((params.get('sala') ?? '').toUpperCase())
    return (
      <section className="stack narrow">
        <div className="quiz-top"><Link to="/juegos" className="quiz-close" aria-label="Volver a juegos">✕</Link></div>
        <div className="center stack">
          <Mascot size={110} mood="celebrate" />
          <h1>⚔️ Retar a compañeros</h1>
          <p className="muted">{invited ? 'Te invitaron a un reto. Escribe tu nombre y entra.' : 'Jueguen a la vez, cada uno en su celular o computadora. ¡A ver quién gana!'}</p>
        </div>
        <label className="field">
          Tu nombre o apodo
          <input value={myName} maxLength={NAME_MAX} placeholder="Ej. Ana" onChange={(e) => setName(e.target.value)} />
        </label>
        {room.error && <p className="auth__error" role="alert">{room.error}</p>}
        {status === 'entrando' ? (
          <p className="center"><strong>Conectando…</strong></p>
        ) : (
          <>
            {!invited && <button className="btn btn--green" disabled={!myName.trim()} onClick={() => enter()}>Crear una sala</button>}
            <form className="join-code" onSubmit={join}>
              <label htmlFor="sala">{invited ? 'Código de la sala' : '¿Ya tienes un código? Entra a la sala'}</label>
              <div className="join-code__row">
                <input id="sala" value={typed} maxLength={4} placeholder="Ej. PUMA" autoComplete="off" autoCapitalize="characters" onChange={(e) => setTyped(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
                <button className="btn btn--small" type="submit" disabled={!isRoomCode(typed) || !myName.trim()}>Entrar</button>
              </div>
            </form>
            {invited && <button className="link-btn center" onClick={() => { setParams({}, { replace: true }); setTyped('') }}>Prefiero crear mi propia sala</button>}
          </>
        )}
      </section>
    )
  }

  if (round && view === 'juego') {
    const meIn = round.players.find((p) => p.id === me)
    const mySide: Side = round.players[round.seed % 2]?.id === me ? 1 : 2
    const rivalName = round.players.find((p) => p.id !== me)?.name ?? 'Rival'

    let body
    if (round.game === RACE) {
      body = (
        <RaceTrack
          key={round.id}
          topic={isTopic(round.topic) ? round.topic : 'tablas'}
          group={{
            seed: round.seed,
            name: meIn?.name ?? 'Tú',
            color: meIn?.color ?? PLAYER_COLORS[0],
            rivals: () => [...rivals.current.values()],
            onState: ({ prog, speed, lane, score, done }) => report({ prog, score, done, total: GROUP_GATES }, { speed, lane }),
          }}
          onOver={(race, ms) => finish(race.correct, race.gates, race.correct * 3 + 15, ms)}
        />
      )
    } else if (!started) {
      body = <Countdown key={round.id} onGo={() => { goAt.current = performance.now(); setStarted(true) }} />
    } else if (round.game === DUEL) {
      body = (
        <>
          {!rivalHere && (
            <div className="card center">
              <p><strong>{rivalName} se desconectó.</strong> Puedes esperar a que vuelva o terminar.</p>
              <button className="btn btn--small" onClick={() => { celebrate(true); finish(1, 1, 15) }}>Terminar y ganar</button>
            </div>
          )}
          <ProductDuel
            key={round.id}
            me={mySide}
            names={mySide === 1 ? { 1: meIn?.name ?? 'Tú', 2: rivalName } : { 1: rivalName, 2: meIn?.name ?? 'Tú' }}
            moves={moves}
            onMove={(list) => {
              setMoves(list)
              send('jugada', { from: me, round: round.id, moves: list })
            }}
            onOver={(winner, firstTry, marks) => {
              const won = winner === mySide
              celebrate(won || winner === 0)
              report({ score: winner === 0 ? 1 : won ? 2 : 0, done: 1, total: 1, fin: true, ms: performance.now() - goAt.current })
              if (marks > 0) record(`juego:${DUEL}`, firstTry, marks, Math.min(100, (won ? 40 : winner === 0 ? 20 : 10) + firstTry * 2))
              setView('final')
            }}
          />
        </>
      )
    } else {
      const progress = (score: number, done: number, total: number) => report({ score, done, total })
      if (round.game === MAKE24) body = <Make24Game round={numbers24} hints={false} onProgress={progress} onFinish={finish} />
      else if (round.game === PUZZLE) body = <UnknownChallenge levels={puzzleLevels} onProgress={progress} onFinish={finish} />
      else if (playingGame) body = <TemplateGame game={playingGame} onProgress={progress} onFinish={(score, total, xp) => finish(score, total, xp)} />
      else body = <p className="muted center">{playingGame === null ? 'Ese juego ya no está disponible.' : 'Cargando juego…'}</p>
    }

    return (
      <div className="stack room-play">
        <div className="room-bar narrow">
          {round.game !== RACE && round.game !== DUEL && (
            <ul className="room-scores" aria-label="Cómo va cada jugador">
              {table.map(({ player, s }) => (
                <li key={player.id} className={player.id === me ? 'room-scores__me' : ''}>
                  <span className="room-dot" style={{ background: player.color }} />
                  <span className="room-scores__name">{player.name}</span>
                  <span className="room-scores__bar"><span style={{ width: `${s.total ? (s.done / s.total) * 100 : 0}%`, background: player.color }} /></span>
                  <strong>{s.fin ? '✓ ' : ''}{s.score}</strong>
                </li>
              ))}
            </ul>
          )}
          <button className="link-btn" onClick={() => window.confirm('¿Salir de la sala? Dejarás el reto.') && exit()}>Salir del reto</button>
        </div>
        {body}
      </div>
    )
  }

  if (round && view === 'final') {
    const place = table.findIndex((t) => t.player.id === me)
    const drawn = round.game === DUEL && table[0]?.s.score === 1 && table[1]?.s.score === 1
    const title = !allDone ? '¡Terminaste! Faltan los demás…' : drawn ? '¡Empate!' : place === 0 ? '¡Ganaste el reto!' : `Quedaste en el puesto ${place + 1}`
    return (
      <section className="stack narrow center result">
        <Mascot size={120} mood={place === 0 || !allDone || place < round.players.length / 2 ? 'celebrate' : 'happy'} />
        <h1>{title}</h1>
        <ol className="ranking">
          {table.map(({ player, s }, i) => (
            <li key={player.id} className={`ranking__row ${player.id === me ? 'ranking__row--me' : ''}`}>
              <span className="ranking__pos">{s.fin ? (medals[i] ?? i + 1) : '…'}</span>
              <span className="room-dot" style={{ background: player.color }} />
              <span className="ranking__name">{player.name}{player.id === me && ' (tú)'}</span>
              <span className="ranking__points">
                {!s.fin
                  ? present.has(player.id) ? (s.total ? `${s.done}/${s.total}` : 'jugando') : 'se fue'
                  : round.game === RACE ? formatMs(s.ms) : round.game === DUEL ? (s.score === 2 ? 'ganó' : s.score === 1 ? 'empate' : '') : `${s.score}/${s.total} · ${formatMs(s.ms)}`}
              </span>
            </li>
          ))}
        </ol>
        {round.game === RACE && <p className="muted">Respuestas correctas: {standings[me]?.score ?? 0} de {standings[me]?.total ?? 0}</p>}
        {isHost ? (
          <>
            <button className="btn btn--green" disabled={count < 2} onClick={start}>{allDone ? '🔁 Revancha' : '🔁 Empezar otra sin esperar'}</button>
            <button className="btn" onClick={() => setView('sala')}>Elegir otro juego</button>
          </>
        ) : (
          <p className="muted">Esperando a que {host?.name ?? 'el anfitrión'} empiece otra…</p>
        )}
        <button className="btn btn--ghost" onClick={exit}>Salir de la sala</button>
      </section>
    )
  }

  // ---------- Sala de espera ----------
  const url = roomUrl(code)
  async function share() {
    const text = `Te reto en OpenAcademy: ${chosenTitle}. Entra a la sala ${code}: ${url}`
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(url)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      }
    } catch {
      // canceló o no se pudo copiar: el código sigue a la vista
    }
  }
  const duelProblem = game === DUEL && count > 2
  return (
    <section className="stack narrow">
      <div className="card classroom-code">
        <span className="muted">Código de la sala</span>
        <strong className="classroom-code__value">{code}</strong>
        <p className="muted">Tus compañeros entran a <strong>Juegos → Retar a compañeros</strong> y escriben este código.</p>
        <button className="btn btn--small" onClick={share}>{copied ? '¡Enlace copiado!' : '📲 Invitar con un enlace'}</button>
      </div>

      <h2 className="section-title">Jugadores ({count} de {MAX_PLAYERS})</h2>
      <ul className="room-players">
        {players.map((p, i) => (
          <li key={p.id} className={p.id === me ? 'room-players__me' : ''}>
            <span className="room-dot room-dot--big" style={{ background: PLAYER_COLORS[i % PLAYER_COLORS.length] }}>{p.name.slice(0, 1).toUpperCase()}</span>
            <strong>{p.name}{p.id === me && ' (tú)'}</strong>
            {i === 0 && <span className="badge">Dirige</span>}
            {(wins[p.id] ?? 0) > 0 && <span className="room-wins">🏆 {wins[p.id]}</span>}
          </li>
        ))}
      </ul>

      {isHost ? (
        <div className="card">
          <label className="field">
            ¿Qué van a jugar?
            <select value={game} onChange={(e) => setGame(e.target.value)}>
              <optgroup label="Estrategia y acción">
                {strategyGames.map((g) => <option key={g.id} value={g.id}>{g.icon} {g.title}{g.id === DUEL ? ' (de a dos)' : ''}</option>)}
              </optgroup>
              {teacherGames.length > 0 && (
                <optgroup label="Creados por docentes">{teacherGames.map((g) => <option key={g.id} value={g.id}>{g.icon} {g.title}</option>)}</optgroup>
              )}
              <optgroup label="Actividades de práctica">{games.map((g) => <option key={g.id} value={g.id}>{g.icon} {g.title}</option>)}</optgroup>
            </select>
          </label>
          {game === RACE && (
            <div className="filters">
              {(Object.keys(topicLabel) as Topic[]).map((t) => (
                <button key={t} className={`filter ${topic === t ? 'filter--active' : ''}`} onClick={() => setTopic(t)}>{topicLabel[t]}</button>
              ))}
            </div>
          )}
          <button className="btn btn--green" disabled={count < 2 || duelProblem} onClick={start}>
            {count < 2 ? 'Esperando a que entre alguien…' : duelProblem ? 'Este juego es solo para dos' : `¡Empezar el reto! (${count} jugadores)`}
          </button>
        </div>
      ) : (
        <div className="card center">
          <p className="muted">Van a jugar</p>
          <h2>{chosenTitle}{game === RACE && isTopic(topic) ? ` · ${topicLabel[topic]}` : ''}</h2>
          <p>{busy ? 'Hay un reto en curso. Entras en el siguiente.' : `Esperando a que ${host?.name ?? 'el anfitrión'} empiece…`}</p>
        </div>
      )}
      <button className="btn btn--ghost" onClick={exit}>Salir de la sala</button>
    </section>
  )
}
