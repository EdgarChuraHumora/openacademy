import type { RealtimeChannel } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

// Salas de retos en tiempo real (Supabase Realtime). No usan tablas: los mensajes van de un
// jugador a los demás y no se guardan. El plan gratis permite 200 personas conectadas y
// 100 mensajes por segundo en total, por eso los juegos envían pocos mensajes.

export const MAX_PLAYERS = 8
export const NAME_MAX = 14
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ' // sin I ni O, que se confunden con 1 y 0
const CODE = /^[A-HJ-NP-Z]{4}$/

export const isRoomCode = (text: string) => CODE.test(text)
export const newCode = (length = 4) => Array.from({ length }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('')

export interface Player {
  id: string
  name: string
  at: number // cuándo entró
  creator: boolean
}

export type RoomStatus = 'fuera' | 'entrando' | 'dentro'
type Payload = Record<string, unknown>

// Lo que llega de otros jugadores nunca se usa sin revisar
export const num = (v: unknown, min: number, max: number, fallback = min) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
export const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

function readPlayers(channel: RealtimeChannel): Player[] {
  const list: Player[] = []
  for (const [id, entries] of Object.entries(channel.presenceState())) {
    const p = entries[0] as unknown as Payload | undefined
    if (!p) continue
    list.push({ id, name: str(p.name, NAME_MAX).trim() || 'Jugador', at: num(p.at, 0, 1e15), creator: p.creator === true })
  }
  // Primero quien creó la sala; si se va, dirige quien entró antes
  return list.sort((a, b) => Number(b.creator) - Number(a.creator) || a.at - b.at || (a.id < b.id ? -1 : 1))
}

export function useRoom(onMessage: (event: string, payload: Payload) => void) {
  const [me] = useState(() => crypto.randomUUID())
  const [status, setStatus] = useState<RoomStatus>('fuera')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [players, setPlayers] = useState<Player[]>([])
  const channel = useRef<RealtimeChannel | null>(null)
  const handler = useRef(onMessage)
  handler.current = onMessage

  const leave = useCallback((message = '') => {
    if (channel.current) supabase?.removeChannel(channel.current)
    channel.current = null
    setStatus('fuera')
    setPlayers([])
    setCode('')
    setError(message)
  }, [])

  useEffect(
    () => () => {
      if (channel.current) supabase?.removeChannel(channel.current)
      channel.current = null
    },
    [],
  )

  // Sin código crea una sala nueva; con código entra a una que ya existe
  const enter = useCallback(
    (name: string, existing?: string) => {
      if (!supabase) return setError('Los retos necesitan conexión a internet.')
      if (channel.current) supabase.removeChannel(channel.current)
      const creator = !existing
      const room = existing ?? newCode()
      const self = { name: name.trim().slice(0, NAME_MAX) || 'Jugador', at: Date.now(), creator }
      setError('')
      setStatus('entrando')
      const ch = supabase.channel(`reto:${room}`, { config: { presence: { key: me }, broadcast: { self: false } } })
      channel.current = ch
      let checked = false

      ch.on('presence', { event: 'sync' }, () => {
        if (channel.current === ch) setPlayers(readPlayers(ch))
      })
      ch.on('broadcast', { event: '*' }, (m) => {
        if (channel.current === ch) handler.current(m.event, (m.payload ?? {}) as Payload)
      })
      ch.subscribe(async (state) => {
        if (channel.current !== ch) return
        if (state === 'SUBSCRIBED') {
          await ch.track(self)
          if (checked) return // volvió a conectarse
          checked = true
          // Un momento para recibir la lista completa y revisar la sala
          window.setTimeout(() => {
            if (channel.current !== ch) return
            const list = readPlayers(ch)
            const others = list.filter((p) => p.id !== me)
            if (creator && others.length > 0) return enter(name) // ese código ya se estaba usando
            if (!creator && others.length === 0) return leave('No hay nadie en esa sala. Revisa el código o pide que la creen de nuevo.')
            if (list.findIndex((p) => p.id === me) >= MAX_PLAYERS) return leave(`La sala está llena (máximo ${MAX_PLAYERS}).`)
            setPlayers(list)
            setCode(room)
            setStatus('dentro')
          }, 900)
        } else if (!checked && (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT')) {
          leave('No se pudo conectar. Revisa tu internet y vuelve a intentarlo.')
        }
      })
    },
    [me, leave],
  )

  const send = useCallback((event: string, payload: Payload) => {
    channel.current?.send({ type: 'broadcast', event, payload })
  }, [])

  return { me, status, code, error, players, enter, leave, send }
}

export type Room = ReturnType<typeof useRoom>
export const roomUrl = (code: string) => `${window.location.origin}/reto?sala=${code}`
