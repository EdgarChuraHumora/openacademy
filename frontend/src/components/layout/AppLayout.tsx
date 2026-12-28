import { useEffect, type MouseEvent } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import Logo from '../brand/Logo'
import { play } from '../../lib/sound'
import BottomNav from './BottomNav'
import SoundButtons from './SoundButtons'
import TopNav from './TopNav'

export default function AppLayout() {
  // Al cambiar de página, empezar desde arriba
  const { pathname } = useLocation()
  const { profile } = useAuth()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // Sonido suave al tocar botones, solo en los juegos y la Aventura
  const inGames = /^\/(juegos|aventura|reto|salon)/.test(pathname)
  function tapSound(e: MouseEvent<HTMLElement>) {
    if (inGames && (e.target as HTMLElement).closest('.btn, .filter, .link-btn')) play('tap')
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar__inner">
          <Link to="/" aria-label="Ir al inicio">
            <Logo />
          </Link>
          <TopNav />
          <div className="stats-chips">
            <SoundButtons />
            <span className="chip chip--streak" title="Días seguidos">🔥 {profile?.streak ?? 0}</span>
            <span className="chip chip--xp">⭐ {profile?.xp ?? 0} XP</span>
          </div>
        </div>
      </header>
      <main className="content" onClickCapture={tapSound}>
        <Outlet />
      </main>
      <footer className="footer">© OpenAcademy · Creado por Edgar Chura Humora</footer>
      <BottomNav />
    </div>
  )
}
