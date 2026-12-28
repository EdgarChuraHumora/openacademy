import MathText from '../../components/MathText'
import type { ItemTally } from './items'

// Lista de preguntas con cuántos acertaron, para repasar con el salón
export default function HardItems({ items }: { items: ItemTally[] }) {
  return (
    <ol className="hard-items">
      {items.map((x, i) => {
        const seen = x.ok + x.bad
        const pct = seen ? Math.round((100 * x.ok) / seen) : 0
        return (
          <li key={i}>
            <span className="hard-items__text"><MathText text={x.label} /></span>
            <span className="hard-items__bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
            <span className="hard-items__count">{x.ok} de {seen} acertaron</span>
          </li>
        )
      })}
    </ol>
  )
}
