// Lógica de "Llega al 24" (sin React): con 4 números y + − × ÷ hay que llegar a 24.
// Se usan fracciones exactas para que 8 ÷ 3 × 3 vuelva a dar 8.

export interface Frac {
  n: number
  d: number // siempre positivo
}
export type Op = '+' | '−' | '×' | '÷'
export const OPS: Op[] = ['+', '−', '×', '÷']
export const TARGET = 24

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b))

export function frac(n: number, d = 1): Frac {
  const g = gcd(n, d) || 1
  const s = d < 0 ? -1 : 1
  return { n: (s * n) / g, d: (s * d) / g }
}

export function apply(a: Frac, op: Op, b: Frac): Frac | null {
  if (op === '+') return frac(a.n * b.d + b.n * a.d, a.d * b.d)
  if (op === '−') return frac(a.n * b.d - b.n * a.d, a.d * b.d)
  if (op === '×') return frac(a.n * b.n, a.d * b.d)
  return b.n === 0 ? null : frac(a.n * b.d, a.d * b.n)
}

export const isTarget = (f: Frac) => f.d === 1 && f.n === TARGET
export const show = (f: Frac) => (f.d === 1 ? `${f.n}`.replace('-', '−') : `${f.n}/${f.d}`.replace('-', '−'))

export interface Step {
  i: number
  j: number
  op: Op
}

// Recorre todas las formas de combinar los números; "visit" devuelve true para detenerse
function explore(nums: Frac[], steps: Step[], visit: (steps: Step[]) => boolean): boolean {
  if (nums.length === 1) return isTarget(nums[0]) && visit(steps)
  for (let i = 0; i < nums.length; i++) {
    for (let j = 0; j < nums.length; j++) {
      if (i === j) continue
      for (const op of OPS) {
        if (i > j && (op === '+' || op === '×')) continue // a + b y b + a son lo mismo
        const r = apply(nums[i], op, nums[j])
        if (!r) continue
        const rest = nums.filter((_, k) => k !== i && k !== j)
        if (explore([...rest, r], [...steps, { i, j, op }], visit)) return true
      }
    }
  }
  return false
}

// Primer paso de una solución desde los números que quedan (null = desde aquí ya no se llega)
export function nextStep(nums: Frac[]): Step | null {
  let found: Step | null = null
  explore(nums, [], (steps) => {
    found = steps[0] ?? null
    return true
  })
  return found
}

export function countSolutions(nums: number[]): number {
  let count = 0
  explore(nums.map((n) => frac(n)), [], () => {
    count++
    return false
  })
  return count
}

// Cuantas más formas de llegar al 24, más fácil es el reto
export type Level24 = 1 | 2 | 3
export function levelOf(nums: number[]): Level24 | null {
  const c = countSolutions(nums)
  if (c === 0) return null
  return c >= 40 ? 1 : c >= 12 ? 2 : 3
}


export function makePuzzle(level: Level24, used: string[] = [], random: () => number = Math.random): number[] {
  const digit = () => 1 + Math.floor(random() * 9)
  for (;;) {
    const nums = [digit(), digit(), digit(), digit()]
    if (used.includes([...nums].sort().join())) continue
    if (levelOf(nums) === level) return nums
  }
}

// Una partida: de más fácil a más difícil
export const ROUND_LEVELS: Level24[] = [1, 1, 2, 2, 3]

export function makeRound(random: () => number = Math.random): number[][] {
  const used: string[] = []
  return ROUND_LEVELS.map((level) => {
    const nums = makePuzzle(level, used, random)
    used.push([...nums].sort().join())
    return nums
  })
}
