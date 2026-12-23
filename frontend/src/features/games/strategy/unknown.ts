// Lógica de "Libera la x" (sin React): un puzle donde cada ficha es un término de la ecuación.
// Movimientos: pasar una ficha al otro lado del "=" (cambia de signo), juntar dos fichas
// semejantes del mismo lado y, al final, dividir ambos lados. Se busca usar los menos posibles.

export type Side = 'left' | 'right'
export interface Term {
  id: number
  kind: 'x' | 'n'
  v: number // coeficiente de x, o el número
}
export type Equation = Record<Side, Term[]>

export type Move =
  | { type: 'cross'; id: number }
  | { type: 'join'; a: number; b: number }
  | { type: 'divide' }

export const other = (s: Side): Side => (s === 'left' ? 'right' : 'left')
export const sideOf = (eq: Equation, id: number): Side => (eq.left.some((t) => t.id === id) ? 'left' : 'right')
const find = (eq: Equation, id: number) => [...eq.left, ...eq.right].find((t) => t.id === id)

// ¿Un lado tiene solo la x (con número delante) y el otro solo un número que se puede dividir?
export function divisor(eq: Equation): number | null {
  for (const s of ['left', 'right'] as Side[]) {
    const xs = eq[s]
    const ns = eq[other(s)]
    if (xs.length === 1 && xs[0].kind === 'x' && xs[0].v !== 1 && ns.length <= 1 && ns.every((t) => t.kind === 'n' && t.v % xs[0].v === 0)) {
      return xs[0].v
    }
  }
  return null
}

// Aplica un movimiento; devuelve null si no se puede
export function play(eq: Equation, move: Move): Equation | null {
  if (move.type === 'cross') {
    const t = find(eq, move.id)
    if (!t) return null
    const from = sideOf(eq, t.id)
    const to = other(from)
    return { ...eq, [from]: eq[from].filter((o) => o.id !== t.id), [to]: [...eq[to], { ...t, v: -t.v }] } as Equation
  }
  if (move.type === 'join') {
    const a = find(eq, move.a)
    const b = find(eq, move.b)
    if (!a || !b || a.id === b.id || a.kind !== b.kind) return null
    const s = sideOf(eq, a.id)
    if (s !== sideOf(eq, b.id)) return null
    const v = a.v + b.v
    // La suma queda en el lugar de b; si da 0, las dos fichas desaparecen
    return { ...eq, [s]: eq[s].flatMap((t) => (t.id === a.id ? [] : t.id === b.id ? (v === 0 ? [] : [{ ...t, v }]) : [t])) } as Equation
  }
  const d = divisor(eq)
  if (d === null) return null
  const div = (t: Term) => ({ ...t, v: t.v / d })
  return { left: eq.left.map(div), right: eq.right.map(div) }
}

// Valor de x si ya quedó sola (null = todavía no)
export function solved(eq: Equation): number | null {
  for (const s of ['left', 'right'] as Side[]) {
    const ns = eq[other(s)]
    if (eq[s].length === 1 && eq[s][0].kind === 'x' && eq[s][0].v === 1 && ns.length <= 1 && ns.every((t) => t.kind === 'n')) {
      return ns[0]?.v ?? 0
    }
  }
  return null
}

export function allMoves(eq: Equation): Move[] {
  const moves: Move[] = [...eq.left, ...eq.right].map((t) => ({ type: 'cross', id: t.id }))
  for (const s of ['left', 'right'] as Side[]) {
    eq[s].forEach((a, i) => eq[s].slice(i + 1).forEach((b) => a.kind === b.kind && moves.push({ type: 'join', a: a.id, b: b.id })))
  }
  if (divisor(eq) !== null) moves.push({ type: 'divide' })
  return moves
}

const key = (eq: Equation) => (['left', 'right'] as Side[]).map((s) => eq[s].map((t) => t.kind + t.v).sort().join()).join('=')

// Camino más corto hasta despejar la x (búsqueda por niveles)
export function shortest(start: Equation): Move[] | null {
  let layer: { eq: Equation; path: Move[] }[] = [{ eq: start, path: [] }]
  const seen = new Set([key(start)])
  for (let depth = 0; depth < 12 && layer.length; depth++) {
    const next: typeof layer = []
    for (const { eq, path } of layer) {
      if (solved(eq) !== null) return path
      for (const m of allMoves(eq)) {
        const after = play(eq, m)
        if (!after || seen.has(key(after))) continue
        seen.add(key(after))
        next.push({ eq: after, path: [...path, m] })
      }
    }
    layer = next
  }
  return null
}

// Los niveles se escriben corto: "3x 2 = 14" es 3x + 2 = 14
export function parse(text: string): Equation {
  let id = 0
  const side = (part: string): Term[] =>
    part.trim().split(/\s+/).map((t) => {
      const isX = t.endsWith('x')
      const c = isX ? t.slice(0, -1) : t
      return { id: ++id, kind: isX ? 'x' : 'n', v: c === '' ? 1 : c === '-' ? -1 : Number(c) }
    })
  const [l, r] = text.split('=')
  return { left: side(l), right: side(r) }
}

export const LEVELS: string[] = [
  'x 3 = 8',
  'x -4 = 5',
  '3x = 12',
  '2x 5 = 13',
  '7 = 4x -9',
  '3x x 2 = 18',
  '5x = 2x 12',
  '4x 1 = x 13',
  '9 -2x = 3',
  '6x -5 = 2x 7 4',
  '2x 3 x = 15 -x',
  '8 -3x = 2x -12',
]

export const showTerm = (t: Term) => {
  const n = Math.abs(t.v)
  return t.kind === 'x' ? `${n === 1 ? '' : n}x` : `${n}`
}
