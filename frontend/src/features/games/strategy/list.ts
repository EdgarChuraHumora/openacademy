// Juegos de estrategia: tienen su propia pantalla, no salen de una plantilla.
// Esta lista los muestra en Juegos, en el ranking y en las tareas del aula.
export interface StrategyGame {
  id: string // también es su dirección: /juegos/<id>
  title: string
  description: string
  icon: string
  color: 'yellow' | 'green' | 'pink' | 'blue'
  level: 'primaria' | 'secundaria'
}

export const strategyGames: StrategyGame[] = [
  {
    id: 'cuatro-en-linea',
    title: 'Cuatro en línea de productos',
    description: 'Multiplica y haz 4 en línea antes que la computadora o un amigo.',
    icon: '🔢',
    color: 'blue',
    level: 'secundaria',
  },
  {
    id: 'reto-24',
    title: 'Reto 24',
    description: 'Junta cuatro números con +, −, × y ÷ hasta llegar a 24.',
    icon: '🎯',
    color: 'yellow',
    level: 'secundaria',
  },
  {
    id: 'carrera-de-respuestas',
    title: 'Carrera de respuestas',
    description: 'Corre con Opi, esquiva rocas y cruza la puerta con la respuesta correcta.',
    icon: '🏃',
    color: 'green',
    level: 'primaria',
  },
  {
    id: 'puzle-incognita',
    title: 'Puzle de la incógnita',
    description: 'Mueve las fichas de la ecuación hasta dejar sola a la x.',
    icon: '🧩',
    color: 'pink',
    level: 'secundaria',
  },
]
