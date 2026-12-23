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
]
