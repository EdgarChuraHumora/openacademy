// Lógica de la "Carrera de respuestas" (sin React ni dibujo): Opi corre por 3 carriles,
// esquiva rocas y debe pasar por la puerta que tiene la respuesta correcta.

export type Topic = 'tablas' | 'sumas' | 'enteros'
export const topicLabel: Record<Topic, string> = {
  tablas: '✖️ Tablas',
  sumas: '➕ Sumas y restas',
  enteros: '🌡️ Enteros',
}

export const GATES = 20 // puertas hasta la meta corriendo solo
export const GROUP_GATES = 15 // en grupo es más corta
export const LIVES = 3
export const STARS_FOR_LIFE = 5

export interface Question {
  text: string
  answer: number
  values: number[] // valor de la puerta de cada carril
}

// Azar con semilla: con la misma semilla salen las mismas preguntas y rocas para todos
export type Random = () => number
export function seeded(seed: number): Random {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function mix<T>(list: T[], random: Random): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}


// "progress" va de 0 a 1: los ejercicios se ponen más difíciles al avanzar
export function makeRaceQuestion(topic: Topic, progress: number, random: Random = Math.random): Question {
  const rand = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
  const withGates = (text: string, answer: number, near: number[]): Question => {
    const wrong = mix([...new Set(near)].filter((w) => w !== answer), random)
    return { text, answer, values: mix([answer, wrong[0], wrong[1]], random) }
  }
  if (topic === 'tablas') {
    const a = rand(2, progress < 0.3 ? 5 : 9)
    const b = rand(2, 9)
    const p = a * b
    // Al final también se busca el factor que falta
    if (progress > 0.5 && random() < 0.4) return withGates(`${a} × ? = ${p}`, b, [b + 1, b - 1, b + 2])
    return withGates(`${a} × ${b}`, p, [p + a, p - a, p + b, p - b])
  }
  if (topic === 'sumas') {
    const max = progress < 0.4 ? 30 : 80
    const a = rand(10, max)
    const b = rand(5, max)
    if (random() < 0.5) return withGates(`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, a + b + 1, a + b - 1])
    const [x, y] = a >= b ? [a, b] : [b, a]
    const r = x - y
    return withGates(`${x} − ${y}`, r, [r + 10, r + 1, r + 2, ...(r >= 10 ? [r - 10] : [])])
  }
  const a = rand(2, progress < 0.4 ? 9 : 20)
  const b = rand(2, progress < 0.4 ? 9 : 20)
  const near = (r: number) => [-r, a + b, -(a + b), a - b, b - a, r + 2]
  if (random() < 0.5) return withGates(`−${a} + ${b}`, b - a, near(b - a))
  return withGates(`${a} − (−${b})`, a + b, near(a + b))
}

export const showNumber = (n: number) => `${n}`.replace('-', '−')

// p = distancia recorrida: 0 en el horizonte, 1 al llegar a Opi
export type Thing =
  | { id: number; kind: 'gate'; p: number; done: boolean; question: Question }
  | { id: number; kind: 'row'; p: number; done: boolean; rocks: number[]; star: number | null }

export interface RaceEvent {
  id: number
  kind: 'ok' | 'wrong' | 'rock' | 'star' | 'life'
  text: string
}

export interface Race {
  random: Random
  group: boolean // en grupo no hay vidas: los errores frenan y los aciertos aceleran
  goal: number
  slow: number // segundos que le quedan frenado
  topic: Topic
  lane: number // 0, 1 o 2
  lives: number
  stars: number
  correct: number
  gates: number // puertas pasadas
  streak: number
  bestStreak: number
  things: Thing[]
  question: Question
  event: RaceEvent | null
  over: 'meta' | 'sin-vidas' | null
  nextId: number
}

export function newRace(topic: Topic, seed?: number): Race {
  const random = seed === undefined ? Math.random : seeded(seed)
  const question = makeRaceQuestion(topic, 0, random)
  return {
    random, group: seed !== undefined, goal: seed === undefined ? GATES : GROUP_GATES, slow: 0,
    topic, lane: 1, lives: LIVES, stars: 0, correct: 0, gates: 0, streak: 0, bestStreak: 0,
    things: [{ id: 1, kind: 'gate', p: -0.4, done: false, question }],
    question, event: null, over: null, nextId: 2,
  }
}

// Segundos que tarda algo en ir del horizonte a Opi: cada vez menos
export const travelTime = (gates: number) => Math.max(2.3, 4 - gates * 0.09)

const SLOW_SECONDS = 1.6
const GATE_START = -0.65 // la puerta sale detrás de las rocas

// Cuánto avanza "p" por segundo
export function speedOf(race: Race) {
  if (!race.group) return 1 / travelTime(race.gates)
  if (race.slow > 0) return 0.3 / 3.7
  return (1 + 0.12 * Math.min(race.streak, 6)) / 3.7
}

// Avance total medido en puertas (3,5 = a mitad de camino entre la puerta 3 y la 4)
const LEG = 1 - GATE_START
export function progressOf(race: Race) {
  const gate = race.things.find((t) => t.kind === 'gate' && !t.done)
  const part = gate ? (gate.p - GATE_START) / LEG : 0
  return race.gates + Math.max(0, Math.min(1, part))
}
export const legsPerSecond = (race: Race) => speedOf(race) / LEG
// Dónde se ve a un rival en la pista, según cuántas puertas me lleva
export const rivalPosition = (mine: number, theirs: number) => 1 - (theirs - mine) * LEG

export function moveLane(race: Race, lane: number) {
  if (!race.over) race.lane = Math.max(0, Math.min(2, lane))
}

function addCycle(race: Race) {
  race.question = makeRaceQuestion(race.topic, race.gates / race.goal, race.random)
  // Siempre queda al menos un carril libre
  const lanes = mix([0, 1, 2], race.random)
  const rocks = lanes.slice(0, race.gates < 5 ? 1 : 2)
  const free = lanes.filter((l) => !rocks.includes(l))
  race.things.push({ id: race.nextId++, kind: 'row', p: 0, done: false, rocks, star: !race.group && race.random() < 0.7 ? free[0] : null })
  // La puerta viene bien detrás de las rocas, para que dé tiempo de pensar y cambiar de carril
  race.things.push({ id: race.nextId++, kind: 'gate', p: GATE_START, done: false, question: race.question })
}

// Avanza la carrera dt segundos (cambia el objeto; la pantalla lo dibuja)
export function stepRace(race: Race, dt: number) {
  if (race.over) return
  const dp = dt * speedOf(race)
  race.slow = Math.max(0, race.slow - dt)
  // Un error quita una vida o, en grupo, frena un momento
  const fail = () => {
    race.streak = 0
    if (race.group) race.slow = SLOW_SECONDS
    else race.lives--
  }
  const say = (kind: RaceEvent['kind'], text: string) => {
    race.event = { id: race.nextId++, kind, text }
  }
  for (const t of [...race.things]) {
    t.p += dp
    if (t.done || t.p < 1) continue
    t.done = true
    if (t.kind === 'row') {
      if (t.rocks.includes(race.lane)) {
        fail()
        say('rock', '¡Ay, una roca!')
      } else if (t.star === race.lane) {
        race.stars++
        say('star', '+1 ⭐')
        if (race.stars % STARS_FOR_LIFE === 0 && race.lives < LIVES) {
          race.lives++
          say('life', '¡Recuperas una vida! ❤️')
        }
      }
    } else {
      const { question } = t
      race.gates++
      const full = question.text.includes('?') ? question.text.replace('?', showNumber(question.answer)) : `${question.text} = ${showNumber(question.answer)}`
      if (question.values[race.lane] === question.answer) {
        race.correct++
        race.streak++
        race.bestStreak = Math.max(race.bestStreak, race.streak)
        say('ok', race.streak >= 3 ? `¡Racha de ${race.streak}! 🔥` : '¡Bien!')
      } else {
        fail()
        say('wrong', full)
      }
      if (race.lives > 0 && race.gates < race.goal) addCycle(race)
    }
    if (race.lives <= 0) race.over = 'sin-vidas'
    else if (race.gates >= race.goal) race.over = 'meta'
    if (race.over) return
  }
  race.things = race.things.filter((t) => t.p < 1.25)
}
