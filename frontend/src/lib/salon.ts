import type { RealtimeChannel } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { num, str } from './room'
import { supabase } from './supabase'

// Reto para todo el salón. A diferencia de las salas pequeñas, los alumnos no se escuchan entre
// ellos: cada uno le avisa solo al docente, y el docente avisa a todos. Así, con 40 alumnos se
// usan unos 50 mensajes por segundo como máximo (el plan gratis permite 100 en todo el proyecto).

export const MAX_STUDENTS = 45
export const isSalonCode = (text: string) => /^[A-HJ-NP-Z]{5}$/.test(text)
export const salonUrl = (code: string) => `${window.location.origin}/salon?sala=${code}`

type Payload = Record<string, unknown>
const toAll = (code: string) => `salon:${code}`
const toTeacher = (code: string) => `salon:${code}:docente`

export type SalonPhase = 'espera' | 'juego' | 'final' | 'cerrada'

// Lo que el docente cuenta a todos
export interface SalonState {
  phase: SalonPhase
  round: number
  seed: number
  game: string
  topic: string
  elapsed: number // milisegundos desde la salida; negativo durante la cuenta regresiva
  ids: string[] // alumnos aceptados
  out: string[] // alumnos que el docente sacó
  closed: boolean
  full: boolean
  order: string[] // del primero al último
}

const idList = (v: unknown) => (Array.isArray(v) ? v.slice(0, 200).map((x) => str(x, 12)) : [])

function readState(p: Payload): SalonState | null {
  const phase = str(p.phase, 10) as SalonPhase
  if (!['espera', 'juego', 'final', 'cerrada'].includes(phase)) return null
  return {
    phase,
    round: num(p.round, 0, 1e15),
    seed: num(p.seed, 0, 4294967295),
    game: str(p.game, 80),
    topic: str(p.topic, 20),
    elapsed: num(p.elapsed, -20_000, 86_400_000, 0),
    ids: idList(p.ids),
    out: idList(p.out),
    closed: p.closed === true,
    full: p.full === true,
    order: idList(p.order),
  }
}

export type Link = 'conectando' | 'conectado' | 'sin-conexion'

// ---------- Docente ----------
export function useSalonTeacher(code: string, onStudent: (event: string, payload: Payload) => void) {
  const [link, setLink] = useState<Link>('conectando')
  const main = useRef<RealtimeChannel | null>(null)
  const handler = useRef(onStudent)
  handler.current = onStudent

  useEffect(() => {
    if (!code || !supabase) return
    const client = supabase
    const channels: RealtimeChannel[] = []
    setLink('conectando')
    // Un instante de espera: si la pantalla se monta dos veces seguidas, conecta solo una
    const timer = window.setTimeout(() => {
      const ready = new Set<string>()
      const open = (topic: string) => {
        const ch = client.channel(topic, { config: { broadcast: { self: false } } })
        channels.push(ch)
        return ch
      }
      const watch = (ch: RealtimeChannel, key: string) =>
        ch.subscribe((state) => {
          if (state === 'SUBSCRIBED') ready.add(key)
          else ready.delete(key)
          setLink(ready.size === 2 ? 'conectado' : state === 'SUBSCRIBED' ? 'conectando' : 'sin-conexion')
        })
      main.current = open(toAll(code))
      const inbox = open(toTeacher(code))
      inbox.on('broadcast', { event: '*' }, (m) => handler.current(m.event, (m.payload ?? {}) as Payload))
      watch(main.current, 'todos')
      watch(inbox, 'buzon')
    }, 30)
    return () => {
      clearTimeout(timer)
      main.current = null
      channels.forEach((ch) => client.removeChannel(ch))
    }
  }, [code])

  const send = useCallback((event: string, payload: object) => {
    main.current?.send({ type: 'broadcast', event, payload })
  }, [])

  return { link, send }
}

// ---------- Alumno ----------
const ID_KEY = 'oa-salon-id'

// El mismo alumno si recarga la página, pero distinto en cada pestaña
function studentId() {
  const fresh = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 10)
  try {
    const old = sessionStorage.getItem(ID_KEY)
    if (old && /^[a-z0-9]{8,10}$/.test(old)) return old
    sessionStorage.setItem(ID_KEY, fresh)
  } catch {
    // sin almacenamiento: si recarga, entra como alguien nuevo
  }
  return fresh
}

const SEND_EVERY = 2500 // milisegundos entre avisos de avance

export function useSalonStudent(onOrder: (order: string[]) => void) {
  const [me] = useState(studentId)
  const [status, setStatus] = useState<'fuera' | 'entrando' | 'dentro'>('fuera')
  const [error, setError] = useState('')
  const [state, setState] = useState<SalonState | null>(null)
  const channel = useRef<RealtimeChannel | null>(null)
  const box = useRef<RealtimeChannel | null>(null)
  const who = useRef({ name: '', round: 0, inside: false })
  const order = useRef(onOrder)
  order.current = onOrder

  const leave = useCallback((message = '') => {
    for (const ch of [channel.current, box.current]) if (ch) supabase?.removeChannel(ch)
    channel.current = null
    box.current = null
    who.current.inside = false
    setStatus('fuera')
    setState(null)
    setError(message)
  }, [])
  useEffect(() => () => leave(), [leave])

  // Le escribe solo al docente; si falla la red, lo intenta otra vez
  const tell = useCallback(
    async (event: string, payload: Payload, tries = 3): Promise<void> => {
      const ch = box.current
      if (!ch) return
      try {
        await ch.httpSend(event, { ...payload, id: me })
      } catch {
        if (tries > 1) window.setTimeout(() => tell(event, payload, tries - 1), 1200)
      }
    },
    [me],
  )
  const hello = useCallback(() => tell('hola', { name: who.current.name, round: who.current.round }), [tell])

  const enter = useCallback(
    (code: string, name: string) => {
      if (!supabase) return setError('Necesitas conexión a internet.')
      leave()
      who.current = { name, round: 0, inside: false }
      setStatus('entrando')
      const ch = supabase.channel(toAll(code), { config: { broadcast: { self: false } } })
      channel.current = ch
      box.current = supabase.channel(toTeacher(code))
      let heard: SalonState | null = null

      ch.on('broadcast', { event: 'estado' }, (m) => {
        const s = readState((m.payload ?? {}) as Payload)
        if (!s || channel.current !== ch) return
        heard = s
        if (s.phase === 'cerrada') return leave('El docente cerró la sala. ¡Gracias por jugar!')
        if (s.out.includes(me)) return leave('El docente te sacó de la sala.')
        if (!s.ids.includes(me)) return
        const fresh = s.phase === 'juego' && s.round !== who.current.round
        who.current.inside = true
        if (fresh) {
          who.current.round = s.round
          // Confirma que está jugando esta ronda, sin que todos escriban a la vez
          window.setTimeout(hello, Math.random() * 2500)
        }
        setState(s)
        setStatus('dentro')
      })
      ch.on('broadcast', { event: 'puestos' }, (m) => order.current(idList((m.payload as Payload)?.order)))

      const knock = (left: number) => {
        if (channel.current !== ch || who.current.inside) return
        if (left === 0) {
          if (heard?.full) return leave(`El salón está lleno (máximo ${MAX_STUDENTS}).`)
          if (heard?.closed) return leave('El docente cerró la entrada. Pídele que la abra.')
          return leave('No encontramos esa sala. Revisa el código en la pantalla del salón.')
        }
        hello()
        window.setTimeout(() => knock(left - 1), 2600)
      }
      ch.subscribe((s) => {
        if (channel.current !== ch) return
        if (s === 'SUBSCRIBED') {
          if (who.current.inside) hello() // se le había cortado la conexión
          else knock(3)
        } else if (!who.current.inside && (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT')) {
          leave('No se pudo conectar. Revisa tu internet y vuelve a intentarlo.')
        }
      })
    },
    [me, leave, hello],
  )

  // Avances: el primero sale enseguida y los demás se juntan, para no saturar
  const pending = useRef<{ timer: number; at: number; data: Payload | null }>({ timer: 0, at: 0, data: null })
  const progress = useCallback(
    (data: Payload, final = false) => {
      const p = pending.current
      p.data = { ...data, round: who.current.round }
      const flush = () => {
        clearTimeout(p.timer)
        p.timer = 0
        p.at = performance.now()
        if (p.data) tell('avance', p.data, final ? 6 : 1)
        p.data = null
      }
      const wait = p.at + SEND_EVERY - performance.now()
      if (final || wait <= 0) flush()
      else if (!p.timer) p.timer = window.setTimeout(flush, wait)
    },
    [tell],
  )
  useEffect(() => {
    const p = pending.current
    return () => clearTimeout(p.timer)
  }, [])

  return { me, status, error, state, enter, leave, progress }
}

// La pantalla no se apaga mientras se proyecta o se espera el siguiente reto
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    const ask = () => {
      if (!document.hidden) navigator.wakeLock.request('screen').then((l) => (lock = l)).catch(() => {})
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      document.removeEventListener('visibilitychange', ask)
      lock?.release().catch(() => {})
    }
  }, [active])
}
