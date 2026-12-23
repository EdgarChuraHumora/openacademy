import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Mascot from '../components/brand/Mascot'
import { gameSummary, games } from '../features/games/catalog'
import TemplateGame from '../features/games/TemplateGame'
import { celebrate } from '../lib/confetti'
import { useRecordGame } from '../lib/results'
import { useMusic } from '../lib/sound'
import { fetchGame, type UserGame } from '../lib/userGames'

// Portada del juego: jugar solo o retar a otros
function Intro({ game, onPlay }: { game: UserGame; onPlay: () => void }) {
  return (
    <section className="stack narrow center">
      <div className="quiz-top"><Link to="/juegos" className="quiz-close" aria-label="Volver a juegos">✕</Link></div>
      <span className={`intro-icon tile--${game.color}`} aria-hidden="true">{game.icon}</span>
      <h1>{game.title}</h1>
      <p className="muted">{gameSummary(game)}</p>
      {game.author && <p className="muted">Creado por {game.author}</p>}
      <button className="btn btn--green" onClick={onPlay}>▶ Jugar solo</button>
      {game.status !== 'draft' && <Link to={`/reto?juego=${game.id}`} className="btn btn--yellow">⚔️ Retar a compañeros</Link>}
      <Link to={`/ranking?juego=${game.id}`} className="ranking-link">🏆 Ver el ranking de este juego</Link>
    </section>
  )
}

function Play({ game }: { game: UserGame }) {
  const record = useRecordGame()
  const [playing, setPlaying] = useState(false)
  useMusic(playing ? 'calma' : null)
  if (!playing) return <Intro game={game} onPlay={() => setPlaying(true)} />
  return (
    <TemplateGame
      game={game}
      onFinish={(score, total, xp) => {
        celebrate(score >= total / 2)
        record(`juego:${game.id}`, score, total, xp)
      }}
    />
  )
}

// Primero busca entre los juegos de OpenAcademy y, si no está, entre los creados por docentes
// (por su id o por su código de 6 letras).
export default function GamePage() {
  const { id = '' } = useParams()
  const builtIn = games.find((g) => g.id === id)
  const [found, setFound] = useState<{ id: string; game: UserGame | null } | null>(null)

  useEffect(() => {
    if (builtIn) return
    let active = true
    fetchGame(id).then((game) => active && setFound({ id, game }))
    return () => {
      active = false
    }
  }, [id, builtIn])

  const game: UserGame | null | undefined = builtIn ?? (found?.id === id ? found.game : undefined)

  if (game === undefined) return <p className="muted center">Cargando juego…</p>

  if (!game) {
    return (
      <section className="stack narrow center">
        <Mascot mood="sad" />
        <p>Juego no encontrado. Revisa que el código esté bien escrito.</p>
        <Link to="/juegos" className="btn">Volver a juegos</Link>
      </section>
    )
  }

  return (
    <>
      {game.status === 'draft' && <p className="draft-banner">Borrador: solo tú puedes verlo. Publícalo desde el panel docente.</p>}
      {/* key: al cambiar de juego, la pantalla empieza de cero */}
      <Play key={game.id} game={game} />
    </>
  )
}
