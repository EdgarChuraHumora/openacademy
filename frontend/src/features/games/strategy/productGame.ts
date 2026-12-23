// Lógica del "Cuatro en línea de productos" (sin React, para poder probarla aparte).
// Reglas: hay dos fichas (A y B) sobre la fila de factores del 1 al 9. En su turno, el jugador
// mueve UNA ficha a otro número, multiplica los dos factores y marca ese producto en el tablero.
// Gana quien marque 4 casillas seguidas (horizontal, vertical o diagonal).

export type Player = 1 | 2
export type Cell = Player | 0
export type Clip = 'A' | 'B'

export interface Move {
  clip: Clip
  to: number // factor del 1 al 9
  product: number
}

export const FACTORS = [1, 2, 3, 4, 5, 6, 7, 8, 9]
export const SIZE = 6
export const IN_A_ROW = 4

// Los 36 productos distintos de dos factores del 1 al 9, de menor a mayor (tablero de 6 × 6)
export const PRODUCTS: number[] = [...new Set(FACTORS.flatMap((a) => FACTORS.map((b) => a * b)))].sort((x, y) => x - y)

// Todas las líneas de 4 casillas seguidas (como índices del tablero)
export const LINES: number[][] = (() => {
  const lines: number[][] = []
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ]
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      for (const [dr, dc] of dirs) {
        const endR = r + dr * (IN_A_ROW - 1)
        const endC = c + dc * (IN_A_ROW - 1)
        if (endR < 0 || endR >= SIZE || endC < 0 || endC >= SIZE) continue
        lines.push(Array.from({ length: IN_A_ROW }, (_, i) => (r + dr * i) * SIZE + (c + dc * i)))
      }
    }
  }
  return lines
})()

export const cellOf = (product: number) => PRODUCTS.indexOf(product)

// Factores que dan ese producto (para explicar: 24 = 3 × 8 = 4 × 6)
export function factorPairs(product: number): [number, number][] {
  const pairs: [number, number][] = []
  for (const a of FACTORS) for (const b of FACTORS) if (a <= b && a * b === product) pairs.push([a, b])
  return pairs
}

// Jugadas posibles: mover A o B a otro número y que el producto esté libre
// (clips.B = 0 significa que la ficha B aún no está en la fila: solo se puede colocar B)
export function legalMoves(board: Cell[], clips: Record<Clip, number>): Move[] {
  const moves: Move[] = []
  const movable: Clip[] = clips.B === 0 ? ['B'] : ['A', 'B']
  for (const clip of movable) {
    const other = clips[clip === 'A' ? 'B' : 'A']
    for (const to of FACTORS) {
      if (to === clips[clip]) continue
      const product = to * other
      if (board[cellOf(product)] !== 0) continue
      // Si A y B dan el mismo producto con el mismo número, no se repite la jugada
      if (moves.some((m) => m.product === product && m.to === to)) continue
      moves.push({ clip, to, product })
    }
  }
  return moves
}

// Devuelve la línea ganadora de ese jugador, si la tiene
export function winningLine(board: Cell[], player: Player): number[] | null {
  return LINES.find((line) => line.every((i) => board[i] === player)) ?? null
}

function place(board: Cell[], product: number, player: Player): Cell[] {
  const next = [...board]
  next[cellOf(product)] = player
  return next
}

function moveClip(clips: Record<Clip, number>, m: Move): Record<Clip, number> {
  return { ...clips, [m.clip]: m.to }
}

// Cuánto vale el tablero para "player": líneas abiertas con más fichas propias valen más
function evaluate(board: Cell[], player: Player): number {
  const rival: Player = player === 1 ? 2 : 1
  let score = 0
  for (const line of LINES) {
    const mine = line.filter((i) => board[i] === player).length
    const theirs = line.filter((i) => board[i] === rival).length
    if (theirs === 0 && mine > 0) score += 4 ** mine
    if (mine === 0 && theirs > 0) score -= 4 ** theirs
  }
  return score
}

export type Difficulty = 'facil' | 'dificil'

// Jugada de la computadora
export function computerMove(board: Cell[], clips: Record<Clip, number>, me: Player, difficulty: Difficulty): Move | null {
  const moves = legalMoves(board, clips)
  if (moves.length === 0) return null
  const rival: Player = me === 1 ? 2 : 1

  // 1. Si puede ganar ya, gana
  const win = moves.find((m) => winningLine(place(board, m.product, me), me))
  if (win) return win

  if (difficulty === 'facil') {
    // Fácil: a veces se equivoca a propósito
    if (Math.random() < 0.6) return moves[Math.floor(Math.random() * moves.length)]
  }

  // 2. Evita dejarle al rival una jugada ganadora y elige la que mejor deja el tablero
  let best: Move[] = []
  let bestScore = -Infinity
  for (const m of moves) {
    const after = place(board, m.product, me)
    const nextClips = moveClip(clips, m)
    const replies = legalMoves(after, nextClips)
    const rivalWins = replies.some((r) => winningLine(place(after, r.product, rival), rival))
    let score = evaluate(after, me) - (rivalWins ? 100000 : 0)
    // Pocas respuestas para el rival también es bueno (lo encierra)
    score -= replies.length
    if (score > bestScore) {
      bestScore = score
      best = [m]
    } else if (score === bestScore) {
      best.push(m)
    }
  }
  return best[Math.floor(Math.random() * best.length)]
}

// Primera jugada de la partida: solo se coloca la ficha A (sin marcar).
// La computadora la pone en un número del medio.
export function computerFirstClip(): number {
  return [3, 4, 5, 6][Math.floor(Math.random() * 4)]
}

export const emptyBoard = (): Cell[] => Array(SIZE * SIZE).fill(0)

// ---------- Duelo en línea ----------
// Cada mensaje lleva la partida completa como lista de jugadas: si uno se pierde, el siguiente lo repara
export interface OnlineMove {
  clip: Clip
  to: number
}

export interface Match {
  board: Cell[]
  clips: Record<Clip, number>
  turn: Player
  last: number | null
  line: number[]
  winner: Player | 0 | null // 0 = empate
}

// Reconstruye la partida; null si alguna jugada no es válida. Empieza siempre el jugador 1
export function replay(moves: OnlineMove[]): Match | null {
  const m: Match = { board: emptyBoard(), clips: { A: 0, B: 0 }, turn: 1, last: null, line: [], winner: null }
  for (const { clip, to } of moves) {
    if (m.winner !== null || !FACTORS.includes(to)) return null
    if (m.clips.A === 0) {
      if (clip !== 'A') return null
      m.clips.A = to
    } else {
      const move = legalMoves(m.board, m.clips).find((x) => x.clip === clip && x.to === to)
      if (!move) return null
      m.last = cellOf(move.product)
      m.board = place(m.board, move.product, m.turn)
      m.clips = moveClip(m.clips, move)
      const line = winningLine(m.board, m.turn)
      if (line) {
        m.line = line
        m.winner = m.turn
        continue
      }
      if (legalMoves(m.board, m.clips).length === 0) {
        m.winner = 0
        continue
      }
    }
    m.turn = m.turn === 1 ? 2 : 1
  }
  return m
}
