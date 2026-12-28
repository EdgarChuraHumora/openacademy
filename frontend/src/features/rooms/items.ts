import type { GameEntry } from '../games/catalog'
import { makeRound } from '../games/strategy/make24'
import { mix, newRace, seeded, showNumber, stepRace, topicLabel, type Topic } from '../games/strategy/race'
import { LEVELS } from '../games/strategy/unknown'
import { MAKE24, PUZZLE, RACE, type Standing } from './round'

// Qué preguntas salieron en un reto y cómo le fue al salón en cada una.
// Cada alumno envía sus marcas como un texto corto: "1" acertó, "0" falló, "-" no llegó a esa pregunta.

export const isTopic = (t: string): t is Topic => t in topicLabel

// En el puzle, cuatro niveles distintos, del más fácil al más difícil
export const puzzleLevels = (seed: number) =>
  mix(LEVELS.map((_, i) => i).slice(2), seeded(seed)).slice(0, 4).sort((a, b) => a - b)

// Vuelve a generar las preguntas de la carrera con la misma semilla que recibieron los alumnos
function raceQuestions(topic: Topic, seed: number) {
  const race = newRace(topic, seed)
  const list = [race.question]
  for (let guard = 0; !race.over && guard < 20_000; guard++) {
    const before = race.gates
    stepRace(race, 0.05)
    if (race.gates !== before && !race.over) list.push(race.question)
  }
  return list.map((q) => (q.text.includes('?') ? q.text.replace('?', `(${showNumber(q.answer)})`) : `${q.text} = ${showNumber(q.answer)}`))
}

// "6x -5 = 2x 7" se lee 6x − 5 = 2x + 7
const equationText = (level: string) =>
  level
    .split('=')
    .map((side) => side.trim().split(/\s+/).map((t, i) => (i === 0 ? t : t.startsWith('-') ? `− ${t.slice(1)}` : `+ ${t}`)).join(' '))
    .join(' = ')

// El texto de cada pregunta con su respuesta, en el orden de las marcas (admite fórmulas entre $)
export function itemLabels(game: string, topic: string, seed: number, template?: GameEntry): string[] {
  if (game === RACE) return raceQuestions(isTopic(topic) ? topic : 'tablas', seed)
  if (game === MAKE24) return makeRound(seeded(seed)).map((n) => `Llegar a 24 con ${n.join(', ')}`)
  if (game === PUZZLE) return puzzleLevels(seed).map((i) => `Despejar la x en ${equationText(LEVELS[i])}`)
  if (!template) return []
  switch (template.kind) {
    case 'quiz':
      return template.questions.map((q) => `${q.question} → ${q.options[q.answerIndex]}`)
    case 'match':
      return template.pairs.map((p) => `${p.left} → ${p.right}`)
    case 'order':
      return template.problems.map((p) => p.prompt)
    case 'truefalse':
      return template.statements.map((s) => `${s.text} → ${s.answer ? 'verdadero' : 'falso'}`)
    case 'classify':
      return template.items.map((i) => `${i.text} → ${template.groups[i.group]}`)
    case 'domino':
      return template.pairs.map((p) => `${p.question} → ${p.answer}`)
    case 'roulette':
      return template.sectors.map((s) => `${s.question} → ${s.options[s.answerIndex]}`)
  }
}

export interface ItemTally {
  label: string
  ok: number
  bad: number
}

export function tally(labels: string[], standings: Standing[]): ItemTally[] {
  return labels.map((label, i) => ({
    label: label.slice(0, 300),
    ok: standings.filter((s) => s.marks[i] === '1').length,
    bad: standings.filter((s) => s.marks[i] === '0').length,
  }))
}

// Las que más costaron: mayor porcentaje de error primero
export const hardest = (items: ItemTally[], count = 5) =>
  items
    .filter((x) => x.bad > 0)
    .sort((a, b) => b.bad / (b.ok + b.bad) - a.bad / (a.ok + a.bad) || b.bad - a.bad)
    .filter((x, i, list) => list.findIndex((y) => y.label === x.label) === i) // en la carrera una operación puede repetirse
    .slice(0, count)
