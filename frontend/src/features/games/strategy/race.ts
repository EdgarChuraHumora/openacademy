// Lógica de la "Carrera de respuestas" (sin React ni dibujo): Opi corre por 3 carriles,
// esquiva rocas y debe pasar por la puerta que tiene la respuesta correcta.

export type Topic = 'tablas' | 'sumas' | 'enteros'
export const topicLabel: Record<Topic, string> = {
  tablas: '✖️ Tablas',
  sumas: '➕ Sumas y restas',
  enteros: '🌡️ Enteros',
}

export const GATES = 20 // puertas hasta la meta
export const LIVES = 3
export const STARS_FOR_LIFE = 5

export interface Question {
  text: string
  answer: number
  values: number[] // valor de la puerta de cada carril
}

const rand = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1))

function withGates(text: string, answer: number, near: number[]): Question {
  const wrong = [...new Set(near)].filter((w) => w !== answer).sort(() => Math.random() - 0.5)
  const values = [answer, wrong[0], wrong[1]].sort(() => Math.random() - 0.5)
  return { text, answer, values }
}

// "progress" va de 0 a 1: los ejercicios se ponen más difíciles al avanzar
export function makeRaceQuestion(topic: Topic, progress: number): Question {
  if (topic === 'tablas') {
    const a = rand(2, progress < 0.3 ? 5 : 9)
    const b = rand(2, 9)
    const p = a * b
    // Al final también se busca el factor que falta
    if (progress > 0.5 && Math.random() < 0.4) return withGates(`${a} × ? = ${p}`, b, [b + 1, b - 1, b + 2])
    return withGates(`${a} × ${b}`, p, [p + a, p - a, p + b, p - b])
  }
  if (topic === 'sumas') {
    const max = progress < 0.4 ? 30 : 80
    const a = rand(10, max)
    const b = rand(5, max)
    if (Math.random() < 0.5) return withGates(`${a} + ${b}`, a + b, [a + b + 10, a + b - 10, a + b + 1, a + b - 1])
    const [x, y] = a >= b ? [a, b] : [b, a]
    const r = x - y
    return withGates(`${x} − ${y}`, r, [r + 10, r + 1, r + 2, ...(r >= 10 ? [r - 10] : [])])
  }
  const a = rand(2, progress < 0.4 ? 9 : 20)
  const b = rand(2, progress < 0.4 ? 9 : 20)
  const near = (r: number) => [-r, a + b, -(a + b), a - b, b - a, r + 2]
  if (Math.random() < 0.5) return withGates(`−${a} + ${b}`, b - a, near(b - a))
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

export function newRace(topic: Topic): Race {
  const question = makeRaceQuestion(topic, 0)
  return {
    topic, lane: 1, lives: LIVES, stars: 0, correct: 0, gates: 0, streak: 0, bestStreak: 0,
    things: [{ id: 1, kind: 'gate', p: -0.4, done: false, question }],
    question, event: null, over: null, nextId: 2,
  }
}

// Segundos que tarda algo en ir del horizonte a Opi: cada vez menos
export const travelTime = (gates: number) => Math.max(2.3, 4 - gates * 0.09)

export function moveLane(race: Race, lane: number) {
  if (!race.over) race.lane = Math.max(0, Math.min(2, lane))
}

function addCycle(race: Race) {
  race.question = makeRaceQuestion(race.topic, race.gates / GATES)
  // Siempre queda al menos un carril libre
  const lanes = [0, 1, 2].sort(() => Math.random() - 0.5)
  const rocks = lanes.slice(0, race.gates < 5 ? 1 : 2)
  const free = lanes.filter((l) => !rocks.includes(l))
  race.things.push({ id: race.nextId++, kind: 'row', p: 0, done: false, rocks, star: Math.random() < 0.7 ? free[0] : null })
  // La puerta viene bien detrás de las rocas, para que dé tiempo de pensar y cambiar de carril
  race.things.push({ id: race.nextId++, kind: 'gate', p: -0.65, done: false, question: race.question })
}

// Avanza la carrera dt segundos (cambia el objeto; la pantalla lo dibuja)
export function stepRace(race: Race, dt: number) {
  if (race.over) return
  const dp = dt / travelTime(race.gates)
  const say = (kind: RaceEvent['kind'], text: string) => {
    race.event = { id: race.nextId++, kind, text }
  }
  for (const t of [...race.things]) {
    t.p += dp
    if (t.done || t.p < 1) continue
    t.done = true
    if (t.kind === 'row') {
      if (t.rocks.includes(race.lane)) {
        race.lives--
        race.streak = 0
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
        race.lives--
        race.streak = 0
        say('wrong', full)
      }
      if (race.lives > 0 && race.gates < GATES) addCycle(race)
    }
    if (race.lives <= 0) race.over = 'sin-vidas'
    else if (race.gates >= GATES) race.over = 'meta'
    if (race.over) return
  }
  race.things = race.things.filter((t) => t.p < 1.25)
}
