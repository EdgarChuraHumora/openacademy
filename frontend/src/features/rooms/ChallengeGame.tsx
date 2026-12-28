import { useEffect, useMemo, useState } from 'react'
import { games, type OnFinish, type OnProgress } from '../games/catalog'
import { strategyGames } from '../games/strategy/list'
import { makeRound } from '../games/strategy/make24'
import { mix, seeded, topicLabel, type Race, type Topic } from '../games/strategy/race'
import RaceTrack, { type GroupRace } from '../games/strategy/RaceTrack'
import { LEVELS } from '../games/strategy/unknown'
import TemplateGame from '../games/TemplateGame'
import { fetchGame, type UserGame } from '../../lib/userGames'
import { Make24Game } from '../../pages/Make24Page'
import { UnknownChallenge } from '../../pages/UnknownPuzzlePage'
import { DUEL, MAKE24, PUZZLE, RACE } from './round'

export const isTopic = (t: string): t is Topic => t in topicLabel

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

interface ChallengeGameProps {
  game: string
  topic: string
  seed: number // la misma para todos: así reciben las mismas preguntas
  race: Omit<GroupRace, 'seed'>
  raceCountdown?: boolean
  onRaceOver: (race: Race, ms: number) => void
  onProgress: OnProgress
  onFinish: OnFinish
}

// La parte de un reto que juega cada uno en su pantalla (en las salas y en el salón completo).
// El duelo de Cuatro en línea va aparte, porque es por turnos.
export default function ChallengeGame({ game, topic, seed, race, raceCountdown = true, onRaceOver, onProgress, onFinish }: ChallengeGameProps) {
  const template = useGameById(game)
  // Los retos con números al azar se arman una sola vez
  const numbers24 = useMemo(() => (game === MAKE24 ? makeRound(seeded(seed)) : []), [game, seed])
  const levels = useMemo(
    // Cuatro niveles distintos, del más fácil al más difícil
    () => (game === PUZZLE ? mix(LEVELS.map((_, i) => i).slice(2), seeded(seed)).slice(0, 4).sort((a, b) => a - b) : []),
    [game, seed],
  )

  if (game === RACE) return <RaceTrack topic={isTopic(topic) ? topic : 'tablas'} group={{ ...race, seed }} countdown={raceCountdown} onOver={onRaceOver} />
  if (game === MAKE24) return <Make24Game round={numbers24} hints={false} onProgress={onProgress} onFinish={onFinish} />
  if (game === PUZZLE) return <UnknownChallenge levels={levels} onProgress={onProgress} onFinish={onFinish} />
  if (template) return <TemplateGame game={template} onProgress={onProgress} onFinish={onFinish} />
  return <p className="muted center">{template === null ? 'Ese juego ya no está disponible.' : 'Cargando juego…'}</p>
}

// Lista de juegos para elegir qué se juega en un reto
export function GameSelect({ value, onChange, teacherGames, duel = true }: { value: string; onChange: (id: string) => void; teacherGames: UserGame[]; duel?: boolean }) {
  return (
    <label className="field">
      ¿Qué van a jugar?
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <optgroup label="Estrategia y acción">
          {strategyGames.filter((g) => duel || g.id !== DUEL).map((g) => <option key={g.id} value={g.id}>{g.icon} {g.title}{g.id === DUEL ? ' (de a dos)' : ''}</option>)}
        </optgroup>
        {teacherGames.length > 0 && (
          <optgroup label="Creados por docentes">{teacherGames.map((g) => <option key={g.id} value={g.id}>{g.icon} {g.title}</option>)}</optgroup>
        )}
        <optgroup label="Actividades de práctica">{games.map((g) => <option key={g.id} value={g.id}>{g.icon} {g.title}</option>)}</optgroup>
      </select>
    </label>
  )
}

export function TopicFilter({ value, onChange }: { value: string; onChange: (t: Topic) => void }) {
  return (
    <div className="filters">
      {(Object.keys(topicLabel) as Topic[]).map((t) => (
        <button key={t} className={`filter ${value === t ? 'filter--active' : ''}`} onClick={() => onChange(t)}>{topicLabel[t]}</button>
      ))}
    </div>
  )
}

export const gameTitle = (id: string, teacherGames: UserGame[]) =>
  (strategyGames.find((g) => g.id === id) ?? [...games, ...teacherGames].find((g) => g.id === id))?.title ?? 'Juego'
