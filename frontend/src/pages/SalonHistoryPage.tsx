import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import HardItems from '../features/rooms/HardItems'
import { hardest } from '../features/rooms/items'
import { formatMs } from '../features/rooms/round'
import { useAuth } from '../lib/auth'
import { pctClass, type Classroom } from '../lib/classrooms'
import { downloadCsv } from '../lib/csv'
import { averageOf, deleteRound, fetchRound, fetchRounds, pctOf, progressByStudent, type SavedRound } from '../lib/salonHistory'
import { supabase } from '../lib/supabase'
import { TeacherGate, useIsTeacher } from './TeacherPage'

const day = (iso: string) => new Date(iso).toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const hour = (iso: string) => new Date(iso).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })

function Trend({ change }: { change: number | null }) {
  if (change === null) return <span className="muted">—</span>
  if (change >= 5) return <span className="pct pct--ok">▲ +{change}</span>
  if (change <= -5) return <span className="pct pct--low">▼ {`${change}`.replace('-', '−')}</span>
  return <span className="muted">= igual</span>
}

// /docente/retos: historial de los retos del salón y progreso por alumno
export default function SalonHistoryPage() {
  const { session } = useAuth()
  const isTeacher = useIsTeacher()
  const [params, setParams] = useSearchParams()
  const room = params.get('aula') ?? ''
  const [rooms, setRooms] = useState<Classroom[]>([])
  const [rounds, setRounds] = useState<SavedRound[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!supabase || !session || !isTeacher) return
    supabase.from('classrooms').select('*').eq('owner_id', session.user.id).order('created_at', { ascending: false }).then(({ data }) => setRooms((data as Classroom[]) ?? []))
  }, [session, isTeacher])

  useEffect(() => {
    if (!session || !isTeacher) return
    let active = true
    setRounds(null)
    setFailed(false)
    fetchRounds(room || undefined)
      .then((list) => active && setRounds(list))
      .catch(() => active && setFailed(true))
    return () => {
      active = false
    }
  }, [session, isTeacher, room])

  if (!isTeacher) return <TeacherGate />

  const students = progressByStudent(rounds ?? [])
  return (
    <section className="stack">
      <Link to="/docente" className="back-link">← Panel docente</Link>
      <div className="page-head">
        <h1>📊 Retos del salón</h1>
        <p className="muted">Cada reto que proyectas con tu sesión iniciada queda guardado aquí.</p>
      </div>

      {rooms.length > 0 && (
        <label className="field">
          Ver
          <select value={room} onChange={(e) => setParams(e.target.value ? { aula: e.target.value } : {}, { replace: true })}>
            <option value="">Todos mis retos</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>🏫 {r.name}</option>)}
          </select>
        </label>
      )}

      {failed ? (
        <p className="auth__error" role="alert">No se pudo cargar el historial. Revisa tu conexión y recarga la página.</p>
      ) : rounds === null ? (
        <p className="muted center">Cargando tus retos…</p>
      ) : rounds.length === 0 ? (
        <div className="card center">
          <p>Todavía no hay retos guardados{room ? ' en esta aula' : ''}.</p>
          <Link to="/salon/docente" className="btn btn--green">🏫 Abrir un reto del salón</Link>
        </div>
      ) : (
        <>
          <h2 className="section-title">Retos ({rounds.length})</h2>
          <ul className="teacher-list">
            {rounds.map((r) => {
              const avg = averageOf(r.results)
              return (
                <li key={r.id}>
                  <Link to={`/docente/retos/${r.id}`} className="classroom-card">
                    <span className={`round-pct ${pctClass(avg)}`}>{avg}%</span>
                    <div>
                      <strong>{r.title}</strong>
                      <p className="muted">{day(r.played_at)}, {hour(r.played_at)} · {r.results.length} {r.results.length === 1 ? 'alumno' : 'alumnos'}</p>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>

          <h2 className="section-title">Cómo va cada alumno</h2>
          <p className="muted">Se juntan por apodo, así que pide que usen siempre el mismo. La tendencia compara sus primeros retos con los últimos y aparece desde el cuarto.</p>
          <div className="table-scroll">
            <table className="results-table">
              <thead>
                <tr><th scope="col">Alumno</th><th scope="col">Retos</th><th scope="col">Promedio</th><th scope="col">Tendencia</th></tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.name}>
                    <th scope="row">{s.name}</th>
                    <td>{s.played}</td>
                    <td><span className={pctClass(s.average)}>{s.average}%</span></td>
                    <td><Trend change={s.change} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            className="btn btn--ghost"
            onClick={() => downloadCsv('progreso-del-salon', [['Alumno', 'Retos jugados', 'Promedio (%)', 'Tendencia (puntos)'], ...students.map((s) => [s.name, s.played, s.average, s.change ?? ''])])}
          >
            ⬇️ Descargar el progreso (Excel)
          </button>
        </>
      )}
    </section>
  )
}

// /docente/retos/:id: detalle de un reto
export function SalonRoundPage() {
  const { id = '' } = useParams()
  const { session } = useAuth()
  const isTeacher = useIsTeacher()
  const navigate = useNavigate()
  const [round, setRound] = useState<SavedRound | null | undefined>(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!session || !isTeacher) return
    let active = true
    fetchRound(id).then((r) => active && setRound(r))
    return () => {
      active = false
    }
  }, [id, session, isTeacher])

  if (!isTeacher) return <TeacherGate />
  if (round === undefined) return <p className="muted center">Cargando el reto…</p>
  if (!round) {
    return (
      <section className="stack narrow center">
        <p>No encontramos ese reto entre los tuyos.</p>
        <Link to="/docente/retos" className="btn">Volver al historial</Link>
      </section>
    )
  }

  async function remove() {
    if (!window.confirm('¿Borrar este reto y sus resultados? No se puede deshacer.')) return
    if (await deleteRound(id)) navigate('/docente/retos')
    else setError('No se pudo borrar. Inténtalo de nuevo.')
  }

  const avg = averageOf(round.results)
  const hard = hardest(round.items, 100)
  return (
    <section className="stack">
      <Link to="/docente/retos" className="back-link">← Retos del salón</Link>
      <div className="page-head">
        <h1>{round.title}</h1>
        <p className="muted">{day(round.played_at)}, {hour(round.played_at)}</p>
      </div>
      <div className="stats-grid">
        <div className="stat"><span className="stat__icon">👥</span><strong>{round.results.length}</strong><span className="muted">alumnos</span></div>
        <div className="stat"><span className="stat__icon">🎯</span><strong>{avg}%</strong><span className="muted">promedio</span></div>
        <div className="stat"><span className="stat__icon">🏁</span><strong>{round.results.filter((r) => r.fin).length}</strong><span className="muted">terminaron</span></div>
      </div>

      {round.items.length > 0 && (
        <>
          <h2 className="section-title">📋 Lo que más costó</h2>
          {hard.length > 0 ? <div className="card"><HardItems items={hard} /></div> : <p className="muted">Nadie falló ninguna pregunta. ¡Pueden pasar a algo más difícil!</p>}
        </>
      )}

      <h2 className="section-title">Resultados</h2>
      <div className="table-scroll">
        <table className="results-table">
          <thead>
            <tr><th scope="col">Alumno</th><th scope="col">Correctas</th><th scope="col">%</th><th scope="col">Tiempo</th></tr>
          </thead>
          <tbody>
            {round.results.map((r, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}. {r.name}</th>
                <td>{r.score} de {r.total}</td>
                <td><span className={pctClass(pctOf(r))}>{pctOf(r)}%</span></td>
                <td>{r.fin ? formatMs(r.ms) : <span className="muted">no terminó</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && <p className="auth__error" role="alert">{error}</p>}
      <button
        className="btn btn--ghost"
        onClick={() => downloadCsv(`reto-${round.title}`, [['Puesto', 'Alumno', 'Correctas', 'Total', '%', 'Terminó', 'Tiempo (s)'], ...round.results.map((r, i) => [i + 1, r.name, r.score, r.total, pctOf(r), r.fin ? 'sí' : 'no', r.fin ? Math.round(r.ms / 1000) : ''])])}
      >
        ⬇️ Descargar (Excel)
      </button>
      <button className="btn btn--red" onClick={remove}>Borrar este reto</button>
    </section>
  )
}
