import { lazy, Suspense, type ReactNode } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout'
import HomePage from './pages/HomePage'
import GamesPage from './pages/GamesPage'
import AcademyPage from './pages/AcademyPage'
import ProfilePage from './pages/ProfilePage'
import LoginPage from './pages/LoginPage'
import NewPasswordPage from './pages/NewPasswordPage'
import LabPage from './pages/LabPage'
import BalancePage from './pages/BalancePage'
import FractionStripsPage from './pages/FractionStripsPage'
import GeoboardPage from './pages/GeoboardPage'
import RankingPage from './pages/RankingPage'

// Estas pantallas usan KaTeX (pesado), así que se descargan solo al abrirlas
const GamePage = lazy(() => import('./pages/GamePage'))
const CoursePage = lazy(() => import('./pages/CoursePage'))
const LessonPage = lazy(() => import('./pages/LessonPage'))
const AcademyPracticePage = lazy(() => import('./pages/AcademyPracticePage'))
const TeacherPage = lazy(() => import('./pages/TeacherPage'))
const GameEditorPage = lazy(() => import('./pages/GameEditorPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const TeacherClassroomsPage = lazy(() => import('./pages/TeacherClassroomsPage'))
const TeacherClassroomPage = lazy(() => import('./pages/TeacherClassroomPage'))
const MyClassroomsPage = lazy(() => import('./pages/MyClassroomsPage'))
const JoinClassroomPage = lazy(() => import('./pages/MyClassroomsPage').then((m) => ({ default: m.JoinClassroomPage })))
const ClassroomPage = lazy(() => import('./pages/ClassroomPage'))
const AdventurePage = lazy(() => import('./pages/AdventurePage'))
const BattlePage = lazy(() => import('./pages/BattlePage'))
const ProductGamePage = lazy(() => import('./pages/ProductGamePage'))
const Make24Page = lazy(() => import('./pages/Make24Page'))
const RacePage = lazy(() => import('./pages/RacePage'))
const RoomPage = lazy(() => import('./pages/RoomPage'))
const SalonHistoryPage = lazy(() => import('./pages/SalonHistoryPage'))
const SalonRoundPage = lazy(() => import('./pages/SalonHistoryPage').then((m) => ({ default: m.SalonRoundPage })))
const SalonPage = lazy(() => import('./pages/SalonPage'))
const SalonTeacherPage = lazy(() => import('./pages/SalonTeacherPage'))
const UnknownPuzzlePage = lazy(() => import('./pages/UnknownPuzzlePage'))

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<p className="muted center">Cargando…</p>}>{children}</Suspense>
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/nueva-clave" element={<NewPasswordPage />} />
      {/* Sin menús: se proyecta a pantalla completa */}
      <Route path="/salon/docente" element={<Lazy><SalonTeacherPage /></Lazy>} />
      <Route element={<AppLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/juegos" element={<GamesPage />} />
        <Route path="/juegos/cuatro-en-linea" element={<Lazy><ProductGamePage /></Lazy>} />
        <Route path="/juegos/reto-24" element={<Lazy><Make24Page /></Lazy>} />
        <Route path="/juegos/carrera-de-respuestas" element={<Lazy><RacePage /></Lazy>} />
        <Route path="/juegos/puzle-incognita" element={<Lazy><UnknownPuzzlePage /></Lazy>} />
        <Route path="/salon" element={<Lazy><SalonPage /></Lazy>} />
        <Route path="/reto" element={<Lazy><RoomPage /></Lazy>} />
        <Route path="/juegos/:id" element={<Lazy><GamePage /></Lazy>} />
        <Route path="/academia" element={<AcademyPage />} />
        <Route path="/academia/:courseId" element={<Lazy><CoursePage /></Lazy>} />
        <Route path="/academia/:courseId/clase/:lessonId" element={<Lazy><LessonPage /></Lazy>} />
        <Route
          path="/academia/:courseId/clase/:lessonId/practica"
          element={<Lazy><AcademyPracticePage kind="lesson" /></Lazy>}
        />
        <Route
          path="/academia/:courseId/unidad/:unitId/repaso"
          element={<Lazy><AcademyPracticePage kind="review" /></Lazy>}
        />
        <Route path="/laboratorio" element={<LabPage />} />
        <Route path="/laboratorio/balanza" element={<BalancePage />} />
        <Route path="/laboratorio/fracciones" element={<FractionStripsPage />} />
        <Route path="/laboratorio/geoplano" element={<GeoboardPage />} />
        <Route path="/ranking" element={<RankingPage />} />
        <Route path="/docente" element={<Lazy><TeacherPage /></Lazy>} />
        <Route path="/admin" element={<Lazy><AdminPage /></Lazy>} />
        <Route path="/docente/nuevo" element={<Lazy><GameEditorPage /></Lazy>} />
        <Route path="/docente/editar/:id" element={<Lazy><GameEditorPage /></Lazy>} />
        <Route path="/docente/retos" element={<Lazy><SalonHistoryPage /></Lazy>} />
        <Route path="/docente/retos/:id" element={<Lazy><SalonRoundPage /></Lazy>} />
        <Route path="/docente/aulas" element={<Lazy><TeacherClassroomsPage /></Lazy>} />
        <Route path="/docente/aulas/:id" element={<Lazy><TeacherClassroomPage /></Lazy>} />
        <Route path="/aulas" element={<Lazy><MyClassroomsPage /></Lazy>} />
        <Route path="/aulas/unirse/:code" element={<Lazy><JoinClassroomPage /></Lazy>} />
        <Route path="/aulas/:id" element={<Lazy><ClassroomPage /></Lazy>} />
        <Route path="/aventura" element={<Lazy><AdventurePage /></Lazy>} />
        <Route path="/aventura/batalla/:stageId" element={<Lazy><BattlePage /></Lazy>} />
        <Route path="/perfil" element={<ProfilePage />} />
        <Route
          path="*"
          element={
            <section className="stack narrow center">
              <h1>Página no encontrada</h1>
              <p className="muted">Puede que la app se haya actualizado. Vuelve al inicio.</p>
              <Link to="/" className="btn">Ir al inicio</Link>
            </section>
          }
        />
      </Route>
    </Routes>
  )
}
