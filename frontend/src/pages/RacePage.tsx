import { useState } from 'react'
import { Link } from 'react-router-dom'
import Mascot from '../components/brand/Mascot'
import { GATES, LIVES, STARS_FOR_LIFE, topicLabel, type Race, type Topic } from '../features/games/strategy/race'
import RaceTrack from '../features/games/strategy/RaceTrack'
import { celebrate } from '../lib/confetti'
import { useRecordGame } from '../lib/results'

const XP_PER_GATE = 3
const XP_FINISH = 15
const xpOf = (r: Race) => r.correct * XP_PER_GATE + (r.over === 'meta' ? XP_FINISH : 0)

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
    celebrate(race.over === 'meta')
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
      <button className="btn btn--green" onClick={start}>▶ Correr solo</button>
      <Link to="/reto?juego=carrera-de-respuestas" className="btn btn--yellow">⚔️ Retar a compañeros</Link>
    </section>
  )
}
