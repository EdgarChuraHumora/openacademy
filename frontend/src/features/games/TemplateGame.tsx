import ClassifyPage from '../../pages/ClassifyPage'
import DominoPage from '../../pages/DominoPage'
import MatchPage from '../../pages/MatchPage'
import OrderPage from '../../pages/OrderPage'
import QuizPage from '../../pages/QuizPage'
import RoulettePage from '../../pages/RoulettePage'
import TrueFalsePage from '../../pages/TrueFalsePage'
import type { GameEntry, OnFinish, OnItem, OnProgress } from './catalog'

// Abre un juego con la pantalla de su plantilla
export default function TemplateGame({ game, onFinish, onProgress, onItem }: { game: GameEntry; onFinish: OnFinish; onProgress?: OnProgress; onItem?: OnItem }) {
  const props = { onFinish, onProgress, onItem }
  if (game.kind === 'match') return <MatchPage game={game} {...props} />
  if (game.kind === 'order') return <OrderPage game={game} {...props} />
  if (game.kind === 'truefalse') return <TrueFalsePage game={game} {...props} />
  if (game.kind === 'classify') return <ClassifyPage game={game} {...props} />
  if (game.kind === 'domino') return <DominoPage game={game} {...props} />
  if (game.kind === 'roulette') return <RoulettePage game={game} {...props} />
  return <QuizPage quiz={game} {...props} />
}
