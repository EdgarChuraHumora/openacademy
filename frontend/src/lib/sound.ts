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

let saved = loadPrefs()
let prefs = saved // lo que vale en este momento
let quiet = false
const listeners = new Set<() => void>()

export function setPrefs(change: Partial<Prefs>) {
  prefs = { ...prefs, ...change }
  if (!quiet) {
    saved = prefs
    try {
      localStorage.setItem(KEY, JSON.stringify(saved))
    } catch {
      // sin almacenamiento: la preferencia dura solo esta visita
    }
  }
  unlock()
  updateMusic()
  listeners.forEach((l) => l())
}

// En un reto del salón los celulares empiezan en silencio (suena la pantalla del docente).
// No cambia lo que el alumno tenía guardado; si quiere, lo enciende con los botones
export function setQuiet(on: boolean) {
  quiet = on
  prefs = on ? { effects: false, music: false } : saved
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
let effectsAmp: Amp | null // se arma recién al ganar, para no gastar batería
let musicAmp: Amp
let noiseBuffer: AudioBuffer
const EFFECTS_VOLUME = 1.5
// La música va por debajo de los efectos, para que se oigan bien los aciertos y los golpes
const MUSIC_VOLUME = { carrera: 0.42, batalla: 0.4, calma: 0.36 }

// Amplificador de guitarra eléctrica: distorsión y un filtro que imita el parlante.
// Tres entradas: cuerdas apagadas con la palma, acordes abiertos y la guitarra que lleva la melodía
interface Amp {
  mute: GainNode
  open: GainNode
  lead: GainNode
}

function makeAmp(audio: BaseAudioContext, out: AudioNode): Amp {
  const channel = (drive: number, cut: number, volume: number, oversample: OverSampleType) => {
    const input = audio.createGain()
    const shaper = audio.createWaveShaper()
    const curve = new Float32Array(1024)
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(drive * ((i / (curve.length - 1)) * 2 - 1))
    shaper.curve = curve
    shaper.oversample = oversample
    const low = audio.createBiquadFilter()
    low.type = 'highpass'
    low.frequency.value = 90
    const cabinet = audio.createBiquadFilter()
    cabinet.type = 'lowpass'
    cabinet.frequency.value = cut
    cabinet.Q.value = 0.9
    const volumeNode = audio.createGain()
    volumeNode.gain.value = volume
    input.connect(shaper).connect(low).connect(cabinet).connect(volumeNode).connect(out)
    return { input, end: volumeNode }
  }
  const mute = channel(7, 1300, 0.34, 'none')
  const open = channel(6, 3600, 0.2, '2x')
  const lead = channel(4, 4200, 0.2, '2x')
  // Eco corto para la melodía
  const echo = audio.createDelay(1)
  echo.delayTime.value = 0.24
  const back = audio.createGain()
  back.gain.value = 0.28
  lead.end.connect(echo).connect(back).connect(out)
  back.connect(echo)
  return { mute: mute.input, open: open.input, lead: lead.input }
}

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
  musicBus.gain.value = MUSIC_VOLUME.carrera
  musicBus.connect(limiter)
  effectsAmp = null
  musicAmp = makeAmp(audio, musicBus)
  noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
  const data = noiseBuffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
}

// Los navegadores solo dejan sonar después de que la persona toca la pantalla
export function unlock() {
  if (!prefs.effects && !prefs.music) return
  if (!ctx) {
    if (typeof AudioContext === 'undefined') return
    ctx = new AudioContext({ latencyHint: 'balanced' })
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
  detune?: number // en centésimas de semitono
  sustain?: boolean // mantiene el volumen hasta el final, como una guitarra
}

function tone(audio: BaseAudioContext, freq: number, at: number, dur: number, o: ToneOptions = {}) {
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = o.type ?? 'triangle'
  osc.frequency.setValueAtTime(freq, at)
  if (o.detune) osc.detune.value = o.detune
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
  if (o.sustain) gain.gain.setTargetAtTime(vol * 0.45, at + 0.02, dur * 0.5)
  if (o.sustain) gain.gain.setValueAtTime(vol * 0.5, at + dur * 0.85)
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

// ---------- Guitarras y batería ----------
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

// Acorde de rock: fundamental, quinta y octava
function power(a: BaseAudioContext, amp: Amp, root: number, t: number, dur: number, muted: boolean) {
  const bus = muted ? amp.mute : amp.open
  const o = { type: 'sawtooth' as const, attack: 0.003, bus, sustain: !muted }
  tone(a, hz(root), t, dur, { ...o, vol: 0.3, detune: -6 })
  tone(a, hz(root + 7), t, dur, { ...o, vol: 0.24, detune: 5 })
  if (!muted) tone(a, hz(root + 12), t, dur, { ...o, vol: 0.18, detune: 8 })
}

const drums = {
  kick: (a: BaseAudioContext, t: number, vol: number, bus: GainNode) => {
    tone(a, 150, t, 0.17, { type: 'sine', slide: 46, vol, attack: 0.002, bus })
    noise(a, t, 0.02, { filter: 'highpass', freq: 2500, vol: vol * 0.35, bus })
  },
  snare: (a: BaseAudioContext, t: number, vol: number, bus: GainNode) => {
    tone(a, 235, t, 0.1, { slide: 165, vol: vol * 0.7, attack: 0.002, bus })
    noise(a, t, 0.17, { filter: 'highpass', freq: 1500, vol, bus })
  },
  hat: (a: BaseAudioContext, t: number, vol: number, bus: GainNode) => noise(a, t, 0.045, { filter: 'highpass', freq: 7500, vol, bus }),
  crash: (a: BaseAudioContext, t: number, vol: number, bus: GainNode) => noise(a, t, 0.9, { filter: 'highpass', freq: 4500, vol, bus }),
  tom: (a: BaseAudioContext, t: number, freq: number, vol: number, bus: GainNode) => tone(a, freq, t, 0.2, { type: 'sine', slide: freq * 0.55, vol, attack: 0.002, bus }),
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
    // Remate de rock: tres golpes, la guitarra sube y un acorde final con aplausos
    const amp = (effectsAmp ??= makeAmp(a, effectsBus))
    for (const [root, d, len] of [[43, 0, 0.13], [43, 0.15, 0.13], [45, 0.3, 0.2], [47, 0.52, 0.2], [48, 0.76, 1.5]]) {
      power(a, amp, root, t + d, len, false)
      drums.kick(a, t + d, 0.34, effectsBus)
      drums.snare(a, t + d, 0.13, effectsBus)
    }
    for (const [note, d, len] of [[67, 0, 0.13], [67, 0.15, 0.13], [72, 0.3, 0.2], [74, 0.52, 0.2], [76, 0.76, 0.3], [79, 1.06, 1.1]]) {
      tone(a, hz(note), t + d, len, { type: 'sawtooth', vol: 0.3, bus: amp.lead, sustain: true, vibrato: len > 1 ? 0.012 : 0 })
    }
    drums.crash(a, t + 0.76, 0.16, effectsBus)
    for (let i = 0; i < 70; i++) {
      const at = 0.8 + Math.random() * 1.9
      noise(a, t + at, 0.035, { freq: 1000 + Math.random() * 1500, q: 1.1, vol: 0.26 * (1 - (at - 0.8) / 2.2) })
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
  style: 'huaynorock' | 'metal' | 'suave'
}

// La carrera es un huayno-rock: el ritmo del huayno (un golpe largo y dos cortos) es el mismo
// "galope" de las guitarras del rock, y la escala pentatónica es común a los dos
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
    bpm: 124,
    style: 'huaynorock',
    bars: [AM, C, C, AM, AM, C, C, AM, F, G, C, AM, F, G, C, AM, AM, G, F, G],
    // Los últimos cuatro compases son solo charango y bombo; después vuelve la banda completa
    lead: [...huaynoA, ...huaynoA, ...huaynoB, ...huaynoB, [0, 32]],
  },
  calma: {
    bpm: 88,
    style: 'suave',
    bars: [C, G, AM, F, C, EM, F, G],
    lead: [
      [0, 4], [79, 4], [74, 6], [0, 2], [72, 4], [76, 4], [69, 6], [0, 2],
      [0, 4], [76, 4], [71, 6], [0, 2], [69, 4], [72, 4], [74, 8],
    ],
  },
  batalla: {
    bpm: 138,
    style: 'metal',
    bars: [EM, EM, C, D, EM, EM, C, D, AM, AM, C, D],
    lead: [
      [76, 3], [79, 1], [78, 2], [76, 2], [71, 6], [0, 2], [72, 3], [76, 1], [74, 2], [72, 2], [74, 4], [78, 4],
      [76, 3], [79, 1], [83, 2], [81, 2], [79, 6], [0, 2], [76, 2], [79, 2], [76, 2], [72, 2], [74, 8],
      [81, 3], [79, 1], [76, 4], [72, 2], [76, 2], [81, 4], [79, 3], [76, 1], [72, 4], [74, 4], [78, 4],
    ],
  },
}
export type SongName = keyof typeof songs

// Banda de rock: guitarras al galope, bajo y batería. "heavy" es la versión metalera de los combates
function rockBand(a: BaseAudioContext, bar: number, s: number, root: number, t: number, len: number, heavy: boolean) {
  const bus = musicBus
  const strum = bar % 4 === 3 // cada cuatro compases, acordes abiertos en vez de galope
  if (strum) {
    if (s === 0 || s === 3 || s === 6) power(a, musicAmp, root, t, len * (s === 6 ? 1.9 : 2.8), false)
  } else if (s === 0) power(a, musicAmp, root, t, len * 1.9, false)
  else if (s !== 1 && s !== 5) power(a, musicAmp, root, t, len * 0.8, true)
  if (s % 2 === 0) tone(a, hz(root), t, len * 1.8, { vol: 0.4, bus })

  const fill = bar % 8 === 7 && s >= 4 // redoble al cerrar cada vuelta
  if (heavy ? s % 2 === 0 || s === 3 || s === 7 : s === 0 || s === (bar % 2 ? 2 : 6) || s === 3) drums.kick(a, t, 0.6, bus)
  if (fill) drums.tom(a, t, [250, 210, 170, 130][s - 4], 0.5, bus)
  if (s === 4 || (fill && s === 7)) drums.snare(a, t, 0.4, bus)
  if (s % 2 === 0) drums.hat(a, t, s % 4 === 0 ? 0.13 : 0.09, bus)
  if (s === 0 && bar % 4 === 0) drums.crash(a, t, 0.16, bus)
}

// Toca un paso (una semicorchea) de la canción; "len" es lo que dura ese paso
export function playStep(a: BaseAudioContext, song: Song, step: number, t: number, len: number) {
  const bus = musicBus
  const barIndex = Math.floor(step / 8) % song.bars.length
  const s = step % 8
  const [bass, ...chord] = song.bars[barIndex]
  // En la carrera, el final de cada vuelta es un respiro de huayno puro
  const breather = song.style === 'huaynorock' && barIndex >= song.bars.length - 4

  if (breather) {
    if (s % 4 === 0) {
      tone(a, hz(s === 0 ? bass : bass + 7), t, len * 1.8, { vol: 0.5, bus })
      drums.kick(a, t, 0.55, bus) // bombo
    }
    // Rasgueo de charango: largo, corto-corto
    if (s % 4 !== 1) chord.forEach((n, i) => tone(a, hz(n + 12), t + i * 0.008, len * 1.2, { type: 'sawtooth', vol: s % 4 === 0 ? 0.08 : 0.11, attack: 0.003, bus }))
    if (s % 4 >= 2) drums.hat(a, t, 0.12, bus) // chajchas
    if (barIndex === song.bars.length - 1 && s >= 4) drums.snare(a, t, 0.16 + 0.07 * (s - 4), bus) // y vuelve la banda
  } else if (song.style === 'suave') {
    // Guitarra limpia, bajo y una batería bajita, para poder pensar
    if (s === 0 || s === 5) tone(a, hz(bass), t, len * (s === 0 ? 4.5 : 2.5), { vol: 0.42, attack: 0.01, bus })
    const pick = [0, 2, 3, 5, 6].indexOf(s)
    if (pick >= 0) {
      const note = hz(chord[[0, 1, 2, 1, 2][pick]] + 12)
      tone(a, note, t, len * 4, { vol: 0.17, attack: 0.004, bus })
      tone(a, note, t, len * 2, { type: 'sawtooth', vol: 0.02, attack: 0.004, bus })
    }
    if (s === 0 || (s === 6 && barIndex % 2 === 1)) drums.kick(a, t, 0.36, bus)
    if (s === 4) drums.snare(a, t, 0.09, bus)
    if (s % 2 === 0) drums.hat(a, t, s % 4 === 0 ? 0.05 : 0.035, bus)
  } else rockBand(a, barIndex, s, bass, t, len, song.style === 'metal')

  // Melodía: suena la nota que empieza justo en este paso
  let at = 0
  const total = song.lead.reduce((sum, [, d]) => sum + d, 0)
  const pos = step % total
  for (const [note, d] of song.lead) {
    if (at === pos && note > 0) {
      const dur = d * len * 0.95
      if (song.style === 'suave') tone(a, hz(note), t, dur * 1.3, { type: 'sine', vol: 0.2, attack: 0.02, vibrato: d > 3 ? 0.006 : 0, bus })
      else {
        // Guitarra solista: dos cuerdas apenas desafinadas, con vibrato en las notas largas
        const o = { type: 'sawtooth' as const, attack: 0.005, sustain: true, vibrato: d > 2 ? 0.014 : 0, bus: musicAmp.lead }
        tone(a, hz(note), t, dur, { ...o, vol: 0.32, detune: -5 })
        tone(a, hz(note), t, dur, { ...o, vol: 0.2, detune: 7 })
      }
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
    fresh.gain.value = target ? MUSIC_VOLUME[target] : 0
    fresh.connect(limiter)
    musicAmp = makeAmp(ctx, fresh)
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
