import { useEffect, useRef, useState } from 'react'
import { play } from '../../lib/sound'

// Cuenta regresiva para que todos empiecen a la vez (la carrera tiene la suya)
export default function Countdown({ onGo }: { onGo: () => void }) {
  const [n, setN] = useState(3)
  const go = useRef(onGo)
  go.current = onGo
  useEffect(() => {
    play('count')
    const t = window.setTimeout(() => {
      if (n > 1) return setN(n - 1)
      play('go')
      go.current()
    }, 800)
    return () => clearTimeout(t)
  }, [n])
  return <div className="room-count"><strong key={n}>{n}</strong></div>
}
