import type { ItemTally } from '../features/rooms/items'
import { supabase } from './supabase'

// Retos del salón guardados (tabla salon_rounds, 0009_retos_salon.sql). Cada docente ve solo los suyos.
export interface SalonResult {
  name: string
  score: number
  total: number
  fin: boolean
  ms: number
}

export interface SavedRound {
  id: string
  classroom_id: string | null
  game_id: string
  title: string
  results: SalonResult[]
  items: ItemTally[]
  played_at: string
}

export const pctOf = (r: SalonResult) => (r.total > 0 ? Math.round((100 * r.score) / r.total) : 0)
export const averageOf = (results: SalonResult[]) =>
  results.length ? Math.round(results.reduce((sum, r) => sum + pctOf(r), 0) / results.length) : 0

export async function saveRound(round: { classroom_id: string | null; round_key: number; game_id: string; title: string; results: SalonResult[]; items: ItemTally[] }) {
  if (!supabase) return false
  const { error } = await supabase.from('salon_rounds').insert(round)
  // 23505: esa ronda ya estaba guardada (por ejemplo, si se recargó la página)
  return !error || error.code === '23505'
}

export async function fetchRounds(classroomId?: string) {
  if (!supabase) return []
  let query = supabase.from('salon_rounds').select('*').order('played_at', { ascending: false }).limit(100)
  if (classroomId) query = query.eq('classroom_id', classroomId)
  const { data, error } = await query
  if (error) throw error
  return (data as SavedRound[]) ?? []
}

export async function fetchRound(id: string) {
  if (!supabase) return null
  const { data } = await supabase.from('salon_rounds').select('*').eq('id', id).maybeSingle()
  return (data as SavedRound | null) ?? null
}

export async function deleteRound(id: string) {
  if (!supabase) return false
  const { error } = await supabase.from('salon_rounds').delete().eq('id', id)
  return !error
}

export interface StudentProgress {
  name: string
  played: number
  average: number
  change: number | null // diferencia entre sus últimos retos y los primeros (null = muy pocos)
}

// Junta los retos por apodo: "ana " y "Ana" son la misma persona
export function progressByStudent(rounds: SavedRound[]): StudentProgress[] {
  const all = new Map<string, { name: string; pcts: number[] }>()
  for (const round of [...rounds].sort((a, b) => a.played_at.localeCompare(b.played_at))) {
    for (const r of round.results) {
      const key = r.name.trim().toLowerCase()
      const entry = all.get(key) ?? { name: r.name.trim(), pcts: [] }
      entry.pcts.push(pctOf(r))
      all.set(key, entry)
    }
  }
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
  return [...all.values()]
    .map(({ name, pcts }) => {
      const half = Math.floor(pcts.length / 2)
      return {
        name,
        played: pcts.length,
        average: Math.round(mean(pcts)),
        change: pcts.length >= 4 ? Math.round(mean(pcts.slice(-half)) - mean(pcts.slice(0, half))) : null,
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
}
