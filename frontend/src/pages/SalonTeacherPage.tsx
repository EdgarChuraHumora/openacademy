import qrcode from 'qrcode-generator'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Logo from '../components/brand/Logo'
import Mascot from '../components/brand/Mascot'
import SoundButtons from '../components/layout/SoundButtons'
import { games } from '../features/games/catalog'
import { topicLabel } from '../features/games/strategy/race'
import { GameSelect, TopicFilter, gameTitle } from '../features/rooms/ChallengeGame'
import HardItems from '../features/rooms/HardItems'
import { hardest, isTopic, itemLabels, tally } from '../features/rooms/items'
import { DUEL, RACE, emptyStanding, formatMs, rank, studentColor, type RoundPlayer, type Standing } from '../features/rooms/round'
import { useAuth } from '../lib/auth'
import type { Classroom } from '../lib/classrooms'
import { celebrate } from '../lib/confetti'
import { downloadCsv } from '../lib/csv'
import { NAME_MAX, newCode, num, str } from '../lib/room'
import { MAX_STUDENTS, salonUrl, useSalonTeacher, useWakeLock, type SalonPhase } from '../lib/salon'
import { saveRound } from '../lib/salonHistory'
import { play, setMusicRate, useMusic } from '../lib/sound'
import { supabase } from '../lib/supabase'
import { usePublishedGames } from '../lib/userGames'
import { useIsTeacher } from './TeacherPage'

const SAVE_KEY = 'oa-salon-docente'
const COUNTDOWN = 4000
const LIMITS = [120, 180, 300, 600, 0] // segundos; 0 = sin límite
const medals = ['🥇', '🥈', '🥉']

interface Student {
  id: string
  name: string
  wins: number
}

interface Salon {
  code: string
  students: Student[]
  out: string[]
  closed: boolean
  phase: Exclude<SalonPhase, 'cerrada'>
  round: { id: number; seed: number; game: string; topic: string; goAt: number; limit: number } | null
  standings: Record<string, Standing>
  room: string // aula donde se guardan los resultados ('' = sin aula)
}

const newSalon = (room = ''): Salon => ({ room, code: newCode(5), students: [], out: [], closed: false, phase: 'espera', round: null, standings: {} })

// Si el docente recarga la página sin querer, puede continuar donde estaba
function savedSalon(): Salon | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(SAVE_KEY) ?? 'null') as { at: number; salon: Salon } | null
    return raw && Date.now() - raw.at < 3 * 3600_000 ? raw.salon : null
  } catch {
    return null
  }
}

function Qr({ text }: { text: string }) {
  const { path, size } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(text)
    qr.make()
    const n = qr.getModuleCount()
    let d = ''
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 2} ${r + 2}h1v1h-1z`
    return { path: d, size: n + 4 }
  }, [text])
  return (
    <svg className="salon-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Código QR para entrar al reto" shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#1b1640" />
    </svg>
  )
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function SalonTeacherPage() {
  const [salon, setSalon] = useState<Salon | null>(null)
  if (!salon) return <Welcome onOpen={setSalon} />
  return <Board key={salon.code} initial={salon} onClose={() => setSalon(null)} />
}

function Welcome({ onOpen }: { onOpen: (salon: Salon) => void }) {
  const [params] = useSearchParams()
  const [saved] = useState(savedSalon)
  return (
    <main className="salon salon--welcome">
      <section className="stack narrow center">
        <div className="quiz-top"><Link to="/reto" className="quiz-close" aria-label="Volver">✕</Link></div>
        <Mascot size={130} mood="celebrate" />
        <h1>🏫 Reto para todo el salón</h1>
        <p className="muted">Proyecta esta pantalla. Hasta {MAX_STUDENTS} alumnos juegan a la vez, cada uno en su celular y sin necesidad de cuenta.</p>
        <button className="btn btn--green" onClick={() => onOpen(newSalon(params.get('aula') ?? ''))}>Abrir el salón</button>
        {saved && saved.students.length > 0 && (
          <button className="btn btn--ghost" onClick={() => onOpen(saved)}>Continuar con la sala {saved.code} ({saved.students.length} alumnos)</button>
        )}
        <div className="card pg-rules">
          <strong>Cómo funciona</strong>
          <ol>
            <li>Los alumnos escanean el QR o escriben el código, y aparecen en esta pantalla.</li>
            <li>Eliges el juego y cuánto tiempo tienen. Todos empiezan juntos.</li>
            <li>Aquí se ve el avance de todo el salón y, al final, el podio.</li>
          </ol>
          <p className="muted">La música suena en esta pantalla; los celulares van en silencio.</p>
        </div>
      </section>
    </main>
  )
}

function Board({ initial, onClose }: { initial: Salon; onClose: () => void }) {
  const [params] = useSearchParams()
  const teacherGames = usePublishedGames()
  const [salon, setSalon] = useState(initial)
  const [game, setGame] = useState(() => {
    const asked = params.get('juego')
    return initial.round?.game ?? (asked && asked !== DUEL ? asked : RACE)
  })
  const [topic, setTopic] = useState(initial.round?.topic || 'tablas')
  const [limit, setLimit] = useState(initial.round?.limit ?? 300)
  const [now, setNow] = useState(() => Date.now())
  const [shown, setShown] = useState(3) // puestos del podio que ya se revelaron
  const [review, setReview] = useState(false) // panel con lo que más costó
  const [saved, setSaved] = useState<'no' | 'guardando' | 'guardado' | 'error'>('no')
  const [rooms, setRooms] = useState<Classroom[] | null>(null) // null = aún cargando
  const room = salon.room ?? ''
  const { session } = useAuth()
  const isTeacher = useIsTeacher()
  const [everyone, setEveryone] = useState(false) // al proyectar se muestran solo los 10 primeros, para no exponer a los últimos
  const screen = useRef<HTMLElement>(null)
  const latest = useRef(salon)
  latest.current = salon
  const { phase, round, students, standings } = salon

  // Guarda la sala por si se recarga la página
  useEffect(() => {
    try {
      sessionStorage.setItem(SAVE_KEY, JSON.stringify({ at: Date.now(), salon }))
    } catch {
      // sin almacenamiento: si recarga, tendrá que abrir otra sala
    }
  }, [salon])
  useWakeLock(true)

  // ---------- Mensajes de los alumnos ----------
  const { link, send } = useSalonTeacher(salon.code, (event, p) => {
    const id = str(p.id, 12)
    if (!/^[a-z0-9]{6,12}$/.test(id)) return
    if (event === 'hola') {
      const s = latest.current
      const known = s.students.some((x) => x.id === id)
      const admitted = known || (!s.closed && !s.out.includes(id) && s.students.length < MAX_STUDENTS)
      if (admitted) {
        if (!known) play('enter')
        setSalon((old) => addStudent(old, id, str(p.name, NAME_MAX).trim() || 'Alumno', num(p.round, 0, 1e15)))
      }
      announceSoon()
    } else if (event === 'avance') {
      const total = num(p.total, 0, 200)
      const s: Standing = {
        score: num(p.score, 0, total), done: num(p.done, 0, total), total, fin: p.fin === true,
        ms: num(p.ms, 0, 3_600_000), prog: num(p.done, 0, total),
        marks: /^[01-]{1,100}$/.test(str(p.marks, 100)) ? str(p.marks, 100) : '',
      }
      const r = latest.current.round
      if (!r || p.round !== r.id || latest.current.phase !== 'juego') return
      if (s.fin && !latest.current.standings[id]?.fin && latest.current.students.some((x) => x.id === id)) play('star')
      setSalon((old) =>
        old.round?.id !== r.id || old.standings[id]?.fin || !old.students.some((x) => x.id === id) ? old : { ...old, standings: { ...old.standings, [id]: s } },
      )
    }
  })

  // ---------- Avisos a todos ----------
  const announce = useCallback(
    (over = false) => {
      const s = latest.current
      const players = playersOf(s)
      send('estado', {
        phase: over ? 'cerrada' : s.phase,
        round: s.round?.id ?? 0,
        seed: s.round?.seed ?? 0,
        game: s.phase === 'juego' ? s.round?.game : pick.current.game,
        topic: s.phase === 'juego' ? s.round?.topic : pick.current.topic,
        elapsed: s.round ? Math.round(Date.now() - s.round.goAt) : 0,
        ids: s.students.map((x) => x.id),
        out: s.out,
        closed: s.closed,
        full: s.students.length >= MAX_STUDENTS,
        order: s.phase === 'final' && s.round ? rank({ game: s.round.game, players }, s.standings).map((t) => t.player.id) : [],
      })
    },
    [send],
  )
  const pick = useRef({ game, topic })
  pick.current = { game, topic }
  // Cuando entran muchos a la vez, se avisa una sola vez por todos
  const soon = useRef(0)
  function announceSoon() {
    if (!soon.current)
      soon.current = window.setTimeout(() => {
        soon.current = 0
        announce()
      }, 800)
  }
  useEffect(() => () => clearTimeout(soon.current), [])
  const roundId = round?.id ?? 0
  const outCount = salon.out.length
  useEffect(() => {
    if (link === 'conectado') announce()
  }, [link, phase, roundId, salon.closed, outCount, announce])

  // ---------- Ronda ----------
  const players = useMemo(() => playersOf(salon), [salon])
  const table = useMemo(() => (round ? rank({ game: round.game, players }, standings) : []), [round, players, standings])
  const finished = players.filter((p) => standings[p.id]?.fin).length
  const sinceGo = round ? now - round.goAt : 0
  const left = round && round.limit > 0 ? Math.max(0, Math.ceil(round.limit - Math.max(0, sinceGo) / 1000)) : null

  useEffect(() => {
    if (phase !== 'juego') return
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [phase])

  function start() {
    setNow(Date.now())
    setSalon((s) => ({
      ...s,
      phase: 'juego',
      standings: {},
      round: { id: Date.now(), seed: Math.floor(Math.random() * 4294967295), game, topic, goAt: Date.now() + COUNTDOWN, limit },
    }))
  }

  const end = useCallback(() => {
    const s = latest.current
    if (s.phase !== 'juego' || !s.round) return
    const best = rank({ game: s.round.game, players: playersOf(s) }, s.standings)[0]
    const champion = best && best.s.score > 0 ? best.player.id : ''
    setShown(0)
    setEveryone(false)
    setReview(false)
    setSaved('no')
    setSalon({ ...s, phase: 'final', students: s.students.map((x) => (x.id === champion ? { ...x, wins: x.wins + 1 } : x)) })
  }, [])

  // Termina cuando acaban todos o se cumple el tiempo
  const allDone = phase === 'juego' && players.length > 0 && finished === players.length && sinceGo > 6000
  const timeUp = phase === 'juego' && left === 0
  useEffect(() => {
    if (!allDone && !timeUp) return
    const t = window.setTimeout(end, timeUp ? 0 : 1500)
    return () => clearTimeout(t)
  }, [allDone, timeUp, end])

  // ---------- Guardar y repasar ----------
  useEffect(() => {
    if (!supabase || !session || !isTeacher) return
    supabase
      .from('classrooms')
      .select('*')
      .eq('owner_id', session.user.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => setRooms((data as Classroom[]) ?? []))
  }, [session, isTeacher])

  // Cómo le fue al salón en cada pregunta
  const items = useMemo(() => {
    if (phase !== 'final' || !round) return []
    const template = [...games, ...teacherGames].find((g) => g.id === round.game)
    return tally(itemLabels(round.game, round.topic, round.seed, template), Object.values(standings))
  }, [phase, round, standings, teacherGames])
  const hard = hardest(items)

  // Quien entró pero nunca jugó no cuenta como 0 en los promedios
  const played = table.filter(({ s }) => s.total > 0)
  const roomName = rooms?.find((r) => r.id === room)?.name

  async function save() {
    if (!round || played.length === 0) return
    setSaved('guardando')
    const ok = await saveRound({
      classroom_id: roomName ? room : null,
      round_key: round.id,
      game_id: round.game,
      title: title(round.game, round.topic).slice(0, 120),
      results: played.map(({ player, s }) => ({ name: player.name, score: s.score, total: s.total, fin: s.fin, ms: Math.round(s.ms) })),
      items: items.filter((x) => x.ok + x.bad > 0),
    })
    setSaved(ok ? 'guardado' : 'error')
  }
  // Con cuenta de docente se guarda solo al terminar cada ronda
  const canSave = phase === 'final' && isTeacher && rooms !== null && played.length > 0
  useEffect(() => {
    if (canSave && saved === 'no') save()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSave, saved])

  // Cada 4 segundos, cada alumno se entera de en qué puesto va
  useEffect(() => {
    if (phase !== 'juego') return
    let before = ''
    const t = setInterval(() => {
      const s = latest.current
      if (!s.round || Date.now() < s.round.goAt) return
      const order = rank({ game: s.round.game, players: playersOf(s) }, s.standings).filter((x) => x.s.done > 0).map((x) => x.player.id)
      if (order.length > 1 && order.join() !== before) send('puestos', { order })
      before = order.join()
    }, 4000)
    return () => clearInterval(t)
  }, [phase, send])

  // ---------- Sonido ----------
  const counting = phase === 'juego' && sinceGo < 0
  const count = counting ? Math.ceil(-sinceGo / 1000) : 0
  useMusic(phase === 'espera' ? 'calma' : phase === 'juego' && !counting ? 'carrera' : null)
  useEffect(() => {
    if (counting) play('count')
    else if (phase === 'juego' && Date.now() - (latest.current.round?.goAt ?? 0) < 1500) play('go')
  }, [counting, count, phase])
  const hurry = left !== null && left <= 10 && left > 0 && phase === 'juego'
  useEffect(() => {
    if (hurry) play('tick')
  }, [hurry, left])
  useEffect(() => {
    if (phase === 'juego' && left !== null && left <= 30) setMusicRate(1.18)
  }, [phase, left])

  // El podio se revela de a poco: tercero, segundo y campeón
  useEffect(() => {
    if (phase !== 'final' || shown >= 3) return
    const t = window.setTimeout(() => {
      setShown(shown + 1)
      if (shown === 2) celebrate(true)
      else play('life')
    }, shown === 2 ? 1500 : 900)
    return () => clearTimeout(t)
  }, [phase, shown])

  function kick(s: Student) {
    if (!window.confirm(`¿Sacar a ${s.name} de la sala?`)) return
    setSalon((old) => {
      const rest = { ...old.standings }
      delete rest[s.id]
      return { ...old, students: old.students.filter((x) => x.id !== s.id), out: [...old.out, s.id], standings: rest }
    })
  }

  function close() {
    if (!window.confirm('¿Cerrar la sala? Los alumnos saldrán del reto.')) return
    announce(true)
    try {
      sessionStorage.removeItem(SAVE_KEY)
    } catch {
      // nada que borrar
    }
    window.setTimeout(onClose, 300)
  }

  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    else screen.current?.requestFullscreen?.().catch(() => {})
  }

  const title = (id: string, t: string) => `${gameTitle(id, teacherGames)}${id === RACE && isTopic(t) ? ` · ${topicLabel[t].replace(/^\S+ /, '')}` : ''}`
  const points = (s: Standing) => (round?.game === RACE ? (s.fin ? formatMs(s.ms) : `${s.done}/${s.total || '…'}`) : `${s.score}${s.total ? ` / ${s.total}` : ''}`)

  return (
    <main className="salon" ref={screen}>
      <header className="salon-top">
        <Logo />
        <span className="salon-top__code">Código <strong>{salon.code}</strong></span>
        {link !== 'conectado' && <span className="status">{link === 'conectando' ? 'Conectando…' : 'Sin conexión: reintentando…'}</span>}
        <span className="salon-top__end">
          <SoundButtons />
          <button className="btn btn--ghost btn--small" onClick={fullscreen}>⛶ Pantalla completa</button>
          <button className="btn btn--ghost btn--small" onClick={close}>Cerrar sala</button>
        </span>
      </header>

      {phase === 'espera' && (
        <>
          <div className="salon-lobby">
            <div className="card salon-join">
              <Qr text={salonUrl(salon.code)} />
              <div>
                <p>Escanea el QR, o entra a</p>
                <strong className="salon-join__url">{window.location.host}/salon</strong>
                <p>y escribe el código</p>
                <strong className="salon-join__code">{salon.code}</strong>
              </div>
            </div>
            <div className="card">
              <GameSelect value={game} onChange={setGame} teacherGames={teacherGames} duel={false} />
              {game === RACE && <TopicFilter value={topic} onChange={setTopic} />}
              <strong>Tiempo</strong>
              <div className="filters">
                {LIMITS.map((s) => (
                  <button key={s} className={`filter ${limit === s ? 'filter--active' : ''}`} onClick={() => setLimit(s)}>{s ? `${s / 60} min` : 'Sin límite'}</button>
                ))}
              </div>
              {isTeacher ? (
                <label className="field">
                  Guardar los resultados en
                  <select value={room} onChange={(e) => setSalon((s) => ({ ...s, room: e.target.value }))}>
                    <option value="">Mi historial, sin aula</option>
                    {rooms?.map((r) => <option key={r.id} value={r.id}>🏫 {r.name}</option>)}
                  </select>
                </label>
              ) : (
                <p className="salon-warning">⚠️ {session ? 'Tu cuenta no es de docente' : 'No iniciaste sesión'}: los resultados no se guardarán. {!session && <Link to="/login">Iniciar sesión</Link>}</p>
              )}
              <button className="btn btn--green" disabled={students.length === 0 || link !== 'conectado'} onClick={start}>
                {students.length === 0 ? 'Esperando a los alumnos…' : `¡Empezar! (${students.length} ${students.length === 1 ? 'alumno' : 'alumnos'})`}
              </button>
              <button className="link-btn center" onClick={() => setSalon((s) => ({ ...s, closed: !s.closed }))}>
                {salon.closed ? '🔓 Permitir que entren más' : '🔒 Cerrar la entrada'}
              </button>
            </div>
          </div>
          <h2 className="section-title">En el salón: {students.length}{salon.closed && ' · entrada cerrada'}</h2>
          {students.length === 0 ? (
            <p className="muted center">Los alumnos aparecerán aquí cuando entren.</p>
          ) : (
            <ul className="salon-students">
              {students.map((s, i) => (
                <li key={s.id}>
                  <button onClick={() => kick(s)} title={`Sacar a ${s.name}`}>
                    <Mascot size={46} color={studentColor(i)} />
                    <strong>{s.name}</strong>
                    {s.wins > 0 && <span>🏆{s.wins > 1 ? s.wins : ''}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {phase === 'juego' && round && (
        <>
          <div className="salon-head">
            <h1>{title(round.game, round.topic)}</h1>
            <span className="salon-head__info">Terminaron <strong>{finished}</strong> de {players.length}</span>
            {left !== null && <span className={`salon-clock ${left <= 10 ? 'salon-clock--hurry' : ''}`}>⏱ {clock(left)}</span>}
            <button className="btn btn--red btn--small" onClick={end}>Terminar</button>
          </div>
          {counting ? (
            <div className="room-count salon-count"><strong key={count}>{count}</strong></div>
          ) : (
            <div className="salon-play">
              <Field players={players} standings={standings} table={table.map((t) => t.player.id)} />
              <ol className="salon-table" aria-label="Los diez primeros">
                {table.slice(0, 10).map(({ player, s }, i) => (
                  <li key={player.id}>
                    <span>{medals[i] ?? i + 1}</span>
                    <span className="room-dot" style={{ background: player.color }} />
                    <strong>{player.name}</strong>
                    <span>{points(s)}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}

      {phase === 'final' && round && (
        <>
          <h1 className="center">🏆 {title(round.game, round.topic)}</h1>
          {table.length === 0 ? (
            <p className="center muted">Nadie llegó a jugar esta ronda.</p>
          ) : (
            <div className="salon-podium">
              {[1, 0, 2].map((i) => {
                const t = table[i]
                const visible = shown >= 3 - i
                return (
                  <div key={i} className={`salon-step salon-step--${i + 1} ${t && visible ? 'salon-step--on' : ''}`}>
                    {t && visible && (
                      <>
                        <Mascot size={i === 0 ? 130 : 100} color={t.player.color} mood="celebrate" />
                        <strong>{t.player.name}</strong>
                        <span>{points(t.s)}</span>
                      </>
                    )}
                    <div className="salon-step__base">{medals[i]}</div>
                  </div>
                )
              })}
            </div>
          )}
          {shown >= 3 && played.length > 0 && (
            <p className="center" role="status">
              {!isTeacher ? (
                <span className="salon-warning">⚠️ No se guardó: {session ? 'tu cuenta no es de docente' : 'no iniciaste sesión'}. Puedes descargar los resultados.</span>
              ) : saved === 'guardado' ? (
                <span className="status status--ok">✓ Guardado en tu historial{roomName ? ` (${roomName})` : ''}</span>
              ) : saved === 'error' ? (
                <button className="btn btn--red btn--small" onClick={save}>No se pudo guardar. Reintentar</button>
              ) : (
                <span className="muted">Guardando…</span>
              )}
            </p>
          )}
          {review && hard.length > 0 && (
            <div className="card salon-review">
              <h2>📋 Lo que más nos costó</h2>
              <HardItems items={hard} />
            </div>
          )}
          <div className="salon-actions">
            {hard.length > 0 && <button className="btn btn--yellow" disabled={shown < 3} onClick={() => setReview(!review)}>{review ? 'Ocultar el repaso' : '📋 Repasar lo que más costó'}</button>}
            <button className="btn btn--green" disabled={students.length === 0} onClick={start}>🔁 Otra ronda</button>
            <button className="btn" onClick={() => setSalon((s) => ({ ...s, phase: 'espera' }))}>Elegir otro juego</button>
            <button
              className="btn btn--ghost"
              disabled={table.length === 0}
              onClick={() =>
                downloadCsv(`salon-${gameTitle(round.game, teacherGames)}`, [
                  ['Puesto', 'Alumno', 'Correctas', 'Total', '%', 'Terminó', 'Tiempo (s)'],
                  ...table.map(({ player, s }, i) => [i + 1, player.name, s.score, s.total, s.total ? Math.round((100 * s.score) / s.total) : 0, s.fin ? 'sí' : 'no', s.fin ? Math.round(s.ms / 1000) : '']),
                ])
              }
            >
              ⬇️ Resultados (Excel)
            </button>
          </div>
          {shown >= 3 && table.length > 3 && (
            <ol className="salon-rest" start={4}>
              {table.slice(3, everyone ? undefined : 10).map(({ player, s }, i) => (
                <li key={player.id}>
                  <span>{i + 4}</span>
                  <span className="room-dot" style={{ background: player.color }} />
                  <strong>{player.name}</strong>
                  <span>{points(s)}</span>
                </li>
              ))}
            </ol>
          )}
          {shown >= 3 && table.length > 10 && (
            <button className="link-btn center" onClick={() => setEveryone(!everyone)}>{everyone ? 'Mostrar solo los 10 primeros' : `Mostrar a los ${table.length}`}</button>
          )}
        </>
      )}
    </main>
  )
}

// Juegan la ronda los que confirmaron que la recibieron
function playersOf(s: Salon): RoundPlayer[] {
  return s.students.flatMap((x, i) => (s.standings[x.id] ? [{ id: x.id, name: x.name, color: studentColor(i) }] : []))
}

function addStudent(s: Salon, id: string, name: string, round: number): Salon {
  let students = s.students
  if (!students.some((x) => x.id === id)) {
    if (students.length >= MAX_STUDENTS) return s
    // Dos alumnos con el mismo nombre: Ana, Ana 2, Ana 3…
    let unique = name
    for (let k = 2; students.some((x) => x.name.toLowerCase() === unique.toLowerCase()); k++) unique = `${name} ${k}`
    students = [...students, { id, name: unique, wins: 0 }]
  }
  const joins = s.phase === 'juego' && s.round?.id === round && !s.standings[id]
  return { ...s, students, standings: joins ? { ...s.standings, [id]: emptyStanding } : s.standings }
}

// La pista del salón: cada Opi avanza según cuánto lleva hecho su alumno
function Field({ players, standings, table }: { players: RoundPlayer[]; standings: Record<string, Standing>; table: string[] }) {
  const n = Math.max(players.length, 1)
  const size = Math.max(42, Math.min(76, 760 / n))
  return (
    <div className="salon-field" aria-label="Avance de cada alumno">
      <span className="salon-field__finish" aria-hidden="true" />
      {players.map((p, i) => {
        const s = standings[p.id] ?? emptyStanding
        const part = s.fin ? 1 : s.total ? s.done / s.total : 0
        const place = table.indexOf(p.id)
        // Con muchos alumnos solo se rotula a los primeros, para que se pueda leer
        const named = n <= 16 || place < 6
        return (
          <div key={p.id} className="salon-runner" style={{ top: `${((i + 0.5) / n) * 92 + 4}%`, left: `${2 + part * 86}%`, zIndex: named ? 2 : 1 }}>
            <Mascot size={size} color={p.color} mood={s.fin ? 'celebrate' : 'happy'} />
            {named && <span style={{ background: p.color }}>{s.fin ? '✓ ' : ''}{p.name}</span>}
          </div>
        )
      })}
    </div>
  )
}
