import { useEffect, useSyncExternalStore } from 'react'

// Sonidos y música de los juegos. Todo se genera con código (Web Audio): no hay archivos
// que descargar, funciona sin conexión y la música es propia de OpenAcademy.

// ---------- Preferencias (se guardan en este navegador) ----------
interface Prefs {
  effects: boolean
  music: boolean
}
const KEY = 'oa-sonido'

function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { effects: raw.effects ?? true, music: raw.music ?? true }
  } catch {
    return { effects: true, music: true }
  }
}

let prefs = loadPrefs()
const listeners = new Set<() => void>()

export function setPrefs(change: Partial<Prefs>) {
  prefs = { ...prefs, ...change }
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    // sin almacenamiento: la preferencia dura solo esta visita
  }
  unlock()
  updateMusic()
  listeners.forEach((l) => l())
}

export function useSoundPrefs() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    () => prefs,
  )
}

// ---------- Motor ----------
let ctx: AudioContext | null = null
let effectsBus: GainNode
let musicBus: GainNode
let limiter: DynamicsCompressorNode
let noiseBuffer: AudioBuffer
const EFFECTS_VOLUME = 1.5
const MUSIC_VOLUME = 0.62

// Conecta las dos salidas (efectos y música) a un limitador para que nunca suene saturado
export function connect(audio: BaseAudioContext) {
  limiter = audio.createDynamicsCompressor()
  limiter.threshold.value = -9
  limiter.knee.value = 6
  limiter.ratio.value = 20
  limiter.attack.value = 0.002
  limiter.connect(audio.destination)
  effectsBus = audio.createGain()
  effectsBus.gain.value = EFFECTS_VOLUME
  effectsBus.connect(limiter)
  musicBus = audio.createGain()
  musicBus.gain.value = MUSIC_VOLUME
  musicBus.connect(limiter)
  noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
  const data = noiseBuffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
}

// Los navegadores solo dejan sonar después de que la persona toca la pantalla
export function unlock() {
  if (!prefs.effects && !prefs.music) return
  if (!ctx) {
    if (typeof AudioContext === 'undefined') return
    ctx = new AudioContext()
    connect(ctx)
  }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {})
}

if (typeof window !== 'undefined') {
  for (const type of ['pointerdown', 'click', 'keydown']) window.addEventListener(type, unlock, { capture: true, passive: true })
  // Al cambiar de aplicación o de pestaña, todo se calla
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    if (document.hidden) ctx.suspend().catch(() => {})
    else ctx.resume().catch(() => {})
  })
}

interface ToneOptions {
  type?: OscillatorType
  vol?: number
  slide?: number // frecuencia a la que termina
  attack?: number
  bus?: GainNode
  vibrato?: number
}

function tone(audio: BaseAudioContext, freq: number, at: number, dur: number, o: ToneOptions = {}) {
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = o.type ?? 'triangle'
  osc.frequency.setValueAtTime(freq, at)
  if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, at + dur)
  if (o.vibrato) {
    const lfo = audio.createOscillator()
    const depth = audio.createGain()
    lfo.frequency.value = 5.5
    depth.gain.value = freq * o.vibrato
    lfo.connect(depth).connect(osc.frequency)
    lfo.start(at)
    lfo.stop(at + dur)
  }
  const vol = o.vol ?? 0.3
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(vol, at + (o.attack ?? 0.008))
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  osc.connect(gain).connect(o.bus ?? effectsBus)
  osc.start(at)
  osc.stop(at + dur + 0.02)
}

interface NoiseOptions {
  filter?: BiquadFilterType
  freq?: number
  slide?: number
  q?: number
  vol?: number
  bus?: GainNode
}

function noise(audio: BaseAudioContext, at: number, dur: number, o: NoiseOptions = {}) {
  const src = audio.createBufferSource()
  src.buffer = noiseBuffer
  const filter = audio.createBiquadFilter()
  filter.type = o.filter ?? 'bandpass'
  filter.frequency.setValueAtTime(o.freq ?? 1000, at)
  if (o.slide) filter.frequency.exponentialRampToValueAtTime(o.slide, at + dur)
  filter.Q.value = o.q ?? 1
  const gain = audio.createGain()
  gain.gain.setValueAtTime(o.vol ?? 0.3, at)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  src.connect(filter).connect(gain).connect(o.bus ?? effectsBus)
  src.start(at, Math.random() * 0.5, dur + 0.02)
}

// ---------- Efectos ----------
// Notas de la racha: cada acierto seguido suena más agudo
const STREAK = [0, 2, 4, 7, 9, 12, 14, 16]

export const effects = {
  // Botones y fichas
  tap: (a: BaseAudioContext, t: number) => tone(a, 480, t, 0.06, { slide: 620, vol: 0.26 }),
  place: (a: BaseAudioContext, t: number) => tone(a, 280, t, 0.1, { type: 'sine', slide: 560, vol: 0.5 }),
  join: (a: BaseAudioContext, t: number) => {
    tone(a, 392, t, 0.1, { vol: 0.25 })
    tone(a, 587, t + 0.07, 0.16, { vol: 0.28 })
  },
  whoosh: (a: BaseAudioContext, t: number) => noise(a, t, 0.16, { freq: 500, slide: 2200, q: 0.8, vol: 0.9 }),
  // Aciertos y errores
  ok: (a: BaseAudioContext, t: number, streak = 0) => {
    const f = 523.25 * 2 ** (STREAK[Math.min(streak, STREAK.length - 1)] / 12)
    tone(a, f, t, 0.13, { vol: 0.28 })
    tone(a, f * 1.5, t + 0.09, 0.24, { vol: 0.3 })
    tone(a, f * 3, t + 0.09, 0.2, { type: 'sine', vol: 0.08 })
  },
  wrong: (a: BaseAudioContext, t: number) => {
    tone(a, 233, t, 0.16, { type: 'square', slide: 208, vol: 0.2 })
    tone(a, 175, t + 0.14, 0.3, { type: 'square', slide: 131, vol: 0.22 })
  },
  // Golpes
  hit: (a: BaseAudioContext, t: number) => {
    tone(a, 170, t, 0.3, { type: 'sine', slide: 42, vol: 0.9, attack: 0.003 })
    noise(a, t, 0.22, { filter: 'lowpass', freq: 1400, slide: 180, vol: 0.55 })
  },
  attack: (a: BaseAudioContext, t: number) => {
    noise(a, t, 0.12, { freq: 900, slide: 3200, q: 1.2, vol: 0.3 })
    tone(a, 210, t + 0.09, 0.24, { type: 'sine', slide: 55, vol: 0.7, attack: 0.003 })
    noise(a, t + 0.09, 0.16, { filter: 'lowpass', freq: 2400, slide: 300, vol: 0.4 })
  },
  critical: (a: BaseAudioContext, t: number) => {
    effects.attack(a, t)
    tone(a, 784, t + 0.12, 0.12, { type: 'square', vol: 0.1 })
    tone(a, 1175, t + 0.2, 0.28, { type: 'square', vol: 0.11 })
  },
  shield: (a: BaseAudioContext, t: number) => {
    for (const [f, v] of [[620, 0.26], [1480, 0.2], [2630, 0.12]]) tone(a, f, t, 0.45, { type: 'sine', vol: v, attack: 0.002 })
  },
  special: (a: BaseAudioContext, t: number) => {
    tone(a, 180, t, 0.45, { type: 'sawtooth', slide: 900, vol: 0.1, attack: 0.15 })
    noise(a, t, 0.5, { freq: 400, slide: 4000, q: 2, vol: 0.22 })
    ;[523, 659, 784, 1047].forEach((f) => tone(a, f, t + 0.42, 0.6, { vol: 0.16 }))
    tone(a, 110, t + 0.42, 0.4, { type: 'sine', slide: 40, vol: 0.7 })
  },
  // Premios
  star: (a: BaseAudioContext, t: number) => [880, 1175, 1760].forEach((f, i) => tone(a, f, t + i * 0.055, 0.16, { type: 'sine', vol: 0.2 })),
  life: (a: BaseAudioContext, t: number) => [440, 554, 659, 880].forEach((f, i) => tone(a, f, t + i * 0.09, 0.22, { vol: 0.25 })),
  coin: (a: BaseAudioContext, t: number) => {
    tone(a, 1175, t, 0.08, { type: 'square', vol: 0.18 })
    tone(a, 1568, t + 0.07, 0.3, { type: 'square', vol: 0.18 })
  },
  // Reloj, salida y turnos
  tick: (a: BaseAudioContext, t: number) => tone(a, 1100, t, 0.05, { type: 'square', vol: 0.3, attack: 0.002 }),
  count: (a: BaseAudioContext, t: number) => tone(a, 440, t, 0.18, { type: 'square', vol: 0.28 }),
  go: (a: BaseAudioContext, t: number) => {
    tone(a, 880, t, 0.5, { type: 'square', vol: 0.24 })
    tone(a, 1319, t, 0.5, { vol: 0.26 })
  },
  enter: (a: BaseAudioContext, t: number) => {
    tone(a, 587, t, 0.1, { type: 'sine', vol: 0.4 })
    tone(a, 880, t + 0.09, 0.2, { type: 'sine', vol: 0.4 })
  },
  // Finales
  win: (a: BaseAudioContext, t: number) => {
    // Fanfarria: sol–do–mi–sol… mi–sol, con acorde final y aplausos
    const lead: [number, number, number][] = [[392, 0, 0.14], [523, 0.13, 0.14], [659, 0.26, 0.14], [784, 0.39, 0.3], [659, 0.65, 0.16], [784, 0.8, 0.9]]
    for (const [f, d, len] of lead) {
      tone(a, f, t + d, len, { type: 'square', vol: 0.11 })
      tone(a, f / 2, t + d, len, { vol: 0.16 })
    }
    for (const f of [262, 330, 392, 523, 1047]) tone(a, f, t + 0.8, 1.1, { vol: 0.09 })
    tone(a, 65, t + 0.8, 0.5, { type: 'sine', slide: 45, vol: 0.6 })
    for (let i = 0; i < 70; i++) {
      const at = 0.7 + Math.random() * 1.9
      noise(a, t + at, 0.035, { freq: 1000 + Math.random() * 1500, q: 1.1, vol: 0.3 * (1 - (at - 0.7) / 2.2) })
    }
  },
  lose: (a: BaseAudioContext, t: number) => {
    ;[392, 370, 349].forEach((f, i) => tone(a, f, t + i * 0.24, 0.22, { vol: 0.28 }))
    tone(a, 330, t + 0.72, 0.9, { vol: 0.28, slide: 294, vibrato: 0.025 })
  },
}
export type EffectName = keyof typeof effects

export function play(name: EffectName, value?: number) {
  if (!prefs.effects || !ctx || ctx.state !== 'running') return
  effects[name](ctx, ctx.currentTime + 0.005, value)
}

// Tics de la ruleta: rápidos al inicio y cada vez más separados
export function playSpin(ms: number) {
  if (!prefs.effects || !ctx || ctx.state !== 'running') return
  const start = ctx.currentTime
  const n = 34
  for (let i = 1; i <= n; i++) effects.tick(ctx, start + (ms / 1000) * (1 - (1 - i / n) ** 0.42))
}

// Vibración corta en celulares que la permiten
export function buzz(ms: number) {
  if (prefs.effects) navigator.vibrate?.(ms)
}

// ---------- Música ----------
// Melodías propias. Cada nota es [nota, duración en semicorcheas]; 0 = silencio.
type Note = [number, number]
interface Song {
  bpm: number
  bars: number[][] // acorde de cada compás (8 semicorcheas), de grave a agudo
  lead: Note[]
  style: 'huayno' | 'calma' | 'batalla'
}

// La carrera va en ritmo de huayno (un golpe largo y dos cortos) y escala pentatónica
const huaynoA: Note[] = [
  [76, 2], [79, 2], [81, 2], [79, 1], [76, 1],
  [74, 2], [76, 1], [74, 1], [72, 2], [69, 2],
  [72, 2], [74, 2], [76, 2], [74, 1], [72, 1],
  [69, 3], [67, 1], [69, 4],
]
const huaynoB: Note[] = [
  [81, 2], [81, 1], [79, 1], [76, 2], [79, 2],
  [76, 2], [74, 1], [72, 1], [74, 4],
  [76, 1], [79, 1], [76, 1], [74, 1], [72, 2], [74, 2],
  [69, 3], [72, 1], [69, 4],
]
const AM = [45, 60, 64, 69]
const C = [48, 60, 64, 67]
const F = [41, 60, 65, 69]
const G = [43, 59, 62, 67]
const EM = [40, 59, 64, 67]
const D = [38, 57, 62, 66]

export const songs: Record<'carrera' | 'calma' | 'batalla', Song> = {
  carrera: {
    bpm: 112,
    style: 'huayno',
    bars: [AM, C, C, AM, AM, C, C, AM, F, G, C, AM, F, G, C, AM, AM, G, F, G],
    // Al final, cuatro compases sin melodía para que respire
    lead: [...huaynoA, ...huaynoA, ...huaynoB, ...huaynoB, [0, 32]],
  },
  calma: {
    bpm: 76,
    style: 'calma',
    bars: [C, G, AM, F, C, EM, F, G],
    lead: [
      [0, 4], [79, 4], [74, 6], [0, 2], [72, 4], [76, 4], [69, 6], [0, 2],
      [0, 4], [76, 4], [71, 6], [0, 2], [69, 4], [72, 4], [74, 8],
    ],
  },
  batalla: {
    bpm: 132,
    style: 'batalla',
    bars: [EM, EM, C, D, EM, EM, C, D, AM, AM, C, D],
    lead: [
      [76, 3], [79, 1], [78, 2], [76, 2], [71, 6], [0, 2], [72, 3], [76, 1], [74, 2], [72, 2], [74, 4], [78, 4],
      [76, 3], [79, 1], [83, 2], [81, 2], [79, 6], [0, 2], [76, 2], [79, 2], [76, 2], [72, 2], [74, 8],
      [81, 3], [79, 1], [76, 4], [72, 2], [76, 2], [81, 4], [79, 3], [76, 1], [72, 4], [74, 4], [78, 4],
    ],
  },
}
export type SongName = keyof typeof songs

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

// Toca un paso (una semicorchea) de la canción; "len" es lo que dura ese paso
export function playStep(a: BaseAudioContext, song: Song, step: number, t: number, len: number) {
  const bus = musicBus
  const bar = song.bars[Math.floor(step / 8) % song.bars.length]
  const beat = step % 4 // posición dentro del tiempo
  const [bass, ...chord] = bar

  if (song.style === 'huayno') {
    if (beat === 0) {
      tone(a, hz(step % 8 === 0 ? bass : bass + 7), t, len * 1.8, { vol: 0.5, bus })
      tone(a, 95, t, 0.16, { type: 'sine', slide: 48, vol: 0.55, bus }) // bombo
    }
    // Rasgueo tipo charango: largo, corto-corto
    if (beat === 0 || beat === 2 || beat === 3) chord.forEach((n, i) => tone(a, hz(n + 12), t + i * 0.008, len * 1.1, { type: 'sawtooth', vol: beat === 0 ? 0.05 : 0.075, attack: 0.003, bus }))
    if (beat >= 2) noise(a, t, 0.04, { filter: 'highpass', freq: 6000, vol: 0.09, bus }) // chajchas
  } else if (song.style === 'calma') {
    if (step % 8 === 0) tone(a, hz(bass), t, len * 7.5, { type: 'sine', vol: 0.32, attack: 0.05, bus })
    if (step % 2 === 0) tone(a, hz(chord[(step / 2) % 3] + 12), t, len * 3, { type: 'sine', vol: 0.15, attack: 0.02, bus })
  } else {
    if (step % 2 === 0) tone(a, hz(bass + (step % 8 === 6 ? 12 : 0)), t, len * 1.6, { type: 'sawtooth', vol: 0.18, bus })
    if (step % 8 === 0 || step % 8 === 5) tone(a, 120, t, 0.18, { type: 'sine', slide: 45, vol: 0.6, bus })
    if (step % 8 === 4) noise(a, t, 0.13, { filter: 'highpass', freq: 1800, vol: 0.2, bus })
    if (step % 2 === 1) noise(a, t, 0.03, { filter: 'highpass', freq: 7000, vol: 0.07, bus })
    if (step % 8 === 0) chord.forEach((n) => tone(a, hz(n), t, len * 7, { vol: 0.06, attack: 0.04, bus }))
  }

  // Melodía: suena la nota que empieza justo en este paso
  let at = 0
  const total = song.lead.reduce((sum, [, d]) => sum + d, 0)
  const pos = step % total
  for (const [note, d] of song.lead) {
    if (at === pos && note > 0) {
      const dur = d * len * 0.95
      if (song.style === 'huayno') {
        // Como una quena: sonido suave, con vibrato y un poco de aire
        tone(a, hz(note), t, dur, { vol: 0.36, attack: 0.02, vibrato: d > 2 ? 0.012 : 0, bus })
        noise(a, t, Math.min(0.08, dur), { freq: hz(note) * 2, q: 6, vol: 0.09, bus })
      } else if (song.style === 'calma') tone(a, hz(note), t, dur * 1.3, { type: 'sine', vol: 0.18, attack: 0.03, bus })
      else tone(a, hz(note), t, dur, { type: 'square', vol: 0.09, attack: 0.01, bus })
    }
    at += d
    if (at > pos) break
  }
}

export const songSteps = (song: Song) => Math.max(song.bars.length * 8, song.lead.reduce((s, [, d]) => s + d, 0))

let wanted: SongName | null = null
let playing: SongName | null = null
let step = 0
let nextAt = 0
let rate = 1
let timer = 0

// Programa los pasos un poquito antes de que suenen, para que el ritmo no se trabe
function schedule() {
  if (!ctx || !playing || ctx.state !== 'running') return
  const song = songs[playing]
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05
  while (nextAt < ctx.currentTime + 0.25) {
    const len = 60 / (song.bpm * rate) / 4
    playStep(ctx, song, step, nextAt, len)
    step = (step + 1) % songSteps(song)
    nextAt += len
  }
}

function updateMusic() {
  const target = prefs.music ? wanted : null
  if (target === playing) return
  clearInterval(timer)
  if (ctx && musicBus) {
    // Lo que ya estaba programado se corta rápido y sin chasquido
    const old = musicBus
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.04)
    const fresh = ctx.createGain()
    fresh.gain.value = target === 'calma' ? MUSIC_VOLUME * 0.55 : MUSIC_VOLUME // la calma va de fondo
    fresh.connect(limiter)
    musicBus = fresh
    window.setTimeout(() => old.disconnect(), 400)
  }
  playing = target
  step = 0
  nextAt = 0
  if (target) timer = window.setInterval(schedule, 70)
}

export function setMusic(song: SongName | null) {
  wanted = song
  rate = 1
  updateMusic()
}

// La música se acelera cuando la carrera se pone más rápida
export function setMusicRate(value: number) {
  rate = Math.max(0.8, Math.min(1.5, value))
}

// Música de fondo mientras la pantalla está abierta
export function useMusic(song: SongName | null) {
  useEffect(() => {
    setMusic(song)
    return () => setMusic(null)
  }, [song])
}
