import type { Player } from '../../lib/room'

// Colores de los jugadores, según su orden en la sala
export const PLAYER_COLORS = ['#6C4CF5', '#F43F5E', '#16A34A', '#F97316', '#0EA5E9', '#DB2777', '#0D9488', '#64748B']

export const RACE = 'carrera-de-respuestas'
export const DUEL = 'cuatro-en-linea'
export const MAKE24 = 'reto-24'
export const PUZZLE = 'puzle-incognita'

export interface RoundPlayer {
  id: string
  name: string
  color: string
}

export interface Round {
  id: number
  seed: number
  game: string
  topic: string
  players: RoundPlayer[]
}

// Cómo va cada jugador en la ronda
export interface Standing {
  score: number
  done: number
  total: number
  fin: boolean
  ms: number // tiempo que tardó (solo si ya terminó)
  prog: number // avance en la pista (solo carrera)
  marks: string // cómo le fue en cada pregunta (solo en el salón)
}

export const emptyStanding: Standing = { score: 0, done: 0, total: 0, fin: false, ms: 0, prog: 0, marks: '' }

// Orden de llegada: la carrera la gana el más rápido; los demás juegos, quien acierta más
// (y si empatan, el que terminó antes)
export function rank(round: Pick<Round, 'game' | 'players'>, standings: Record<string, Standing>) {
  return round.players
    .map((player) => ({ player, s: standings[player.id] ?? emptyStanding }))
    .sort((a, b) => {
      if (round.game === RACE) {
        if (a.s.fin !== b.s.fin) return a.s.fin ? -1 : 1
        return a.s.fin ? a.s.ms - b.s.ms : b.s.prog - a.s.prog
      }
      return b.s.score - a.s.score || Number(b.s.fin) - Number(a.s.fin) || a.s.ms - b.s.ms
    })
}

export function toRoundPlayers(players: Player[]): RoundPlayer[] {
  return players.map((p, i) => ({ id: p.id, name: p.name, color: PLAYER_COLORS[i % PLAYER_COLORS.length] }))
}

export function formatMs(ms: number) {
  const s = ms / 1000
  return s < 60 ? `${s.toFixed(1).replace('.', ',')} s` : `${Math.floor(s / 60)} min ${Math.floor(s % 60)} s`
}

// Colores para un salón completo: siempre distintos entre alumnos cercanos
export const studentColor = (i: number) => `hsl(${Math.round((255 + i * 137.5) % 360)} 68% ${[50, 42, 58][i % 3]}%)`
