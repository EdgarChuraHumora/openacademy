import { play } from './sound'

const COLORS = ['#6c4cf5', '#ffc93c', '#22c55e', '#f43f5e', '#38bdf8']

// Lluvia de confeti sobre toda la pantalla durante unos segundos
export function confetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const canvas = document.createElement('canvas')
  canvas.className = 'confetti'
  canvas.width = window.innerWidth
  canvas.height = window.innerHeight
  // Con la pantalla completa (al proyectar) solo se ve lo que está dentro de ella
  ;(document.fullscreenElement ?? document.body).appendChild(canvas)
  const c = canvas.getContext('2d')
  if (!c) return canvas.remove()
  const w = canvas.width
  const h = canvas.height
  const bits = Array.from({ length: 110 }, (_, i) => ({
    x: w * (i % 2 ? 0.05 : 0.95),
    y: h * 0.75,
    vx: (i % 2 ? 1 : -1) * w * (0.15 + Math.random() * 0.75),
    vy: -h * (0.7 + Math.random() * 0.75),
    size: 6 + Math.random() * 7,
    spin: Math.random() * 8,
    color: COLORS[i % COLORS.length],
  }))
  const start = performance.now()
  let last = start
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const age = (now - start) / 1000
    c.clearRect(0, 0, w, h)
    for (const b of bits) {
      b.vy += h * 1.15 * dt
      b.vx *= 1 - 1.1 * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      c.save()
      c.translate(b.x, b.y)
      c.rotate(b.spin * age)
      c.globalAlpha = Math.max(0, Math.min(1, 3.4 - age))
      c.fillStyle = b.color
      c.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2)
      c.restore()
    }
    if (age < 3.4) requestAnimationFrame(frame)
    else canvas.remove()
  }
  requestAnimationFrame(frame)
}

// Final de un juego: fanfarria y confeti si le fue bien; melodía de ánimo si no
export function celebrate(good: boolean) {
  play(good ? 'win' : 'lose')
  if (good) confetti()
}
