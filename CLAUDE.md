# OpenAcademy: instrucciones para Claude

Lee este archivo completo antes de hacer cualquier cambio. Después lee `docs/PLAN.md` (hoja de ruta) y `docs/IDEAS_MATERIALES.md` (ideas de materiales virtuales).

## Sobre el dueño del proyecto

- **Autor:** Edgar Chura Humora (GitHub: `EdgarChuraHumora`). **OpenAcademy es su marca propia**, un proyecto independiente: no pertenece a ningún colegio ni institución.
- Vive en Perú (relevante para pagos y para el contexto de los problemas).
- Sabe teoría de programación pero **nunca ha programado un proyecto real**. Explícale cada paso en español, sencillo y sin jerga innecesaria.
- Quiere que Claude escriba la mayor parte del código. Él revisa, prueba y decide.
- Por ahora todo debe correr **gratis** (hosting y servicios con plan gratuito).
- Responde siempre en **español**.

## Qué es OpenAcademy

Plataforma web de matemáticas, **para computadora y celular** (diseño responsive + PWA instalable), con tres módulos que comparten el mismo usuario y el mismo progreso (XP, monedas, nivel):

| Módulo | Inspiración | Público | Estado |
|---|---|---|---|
| **Juegos** | Educaplay, Wordwall | Primaria y secundaria | Jugar solo, retar a compañeros (salas de 2 a 8) o reto de todo el salón (hasta 45, para proyectar); 4 juegos de estrategia y acción, y 7 plantillas con datos de prueba (quiz, emparejar, ordenar, V o F, clasificar, dominó, ruleta) |
| **Academia** | Academias pre-u (tipo "Cachimbo") | Secundaria (principal) y pre-universitario | Álgebra: unidades 1 a 3 (12 clases + 3 repasos); videos pendientes |
| **Aventura** | Hero Wars (single player) | Primaria y secundaria | 4 héroes, mapa de 9 etapas, combate por turnos con ejercicios al azar, monedas y tienda de mejoras (React; avance en la cuenta, o en el navegador sin sesión) |

La idea central: lo que el alumno aprende en Academia y gana en Juegos (XP, monedas, "fórmulas desbloqueadas") se usa en Aventura para conseguir y mejorar héroes.

### Roles

| Rol | Puede |
|---|---|
| **Superadmin** (Edgar) | Todo: contenido oficial, aprobar docentes, planes |
| **Institución** (colegio, academia, instituto) | Paga suscripción, agrega docentes y alumnos, ve reportes |
| **Docente** | Crea juegos y cursos, los asigna a sus alumnos, ve resultados |
| **Estudiante** | Juega, estudia, sube de nivel |

Los pagos son para más adelante (alumno premium y suscripción docente o institución). Diseña la base de datos pensando en ello desde el inicio.

## Stack (decidido, no cambiar sin consultar)

- **Frontend:** React 19 + TypeScript + Vite + React Router + `vite-plugin-pwa`. **No usar Astro.**
- **Backend:** Node.js + Express + TypeScript (carpeta `backend/`), pequeño al inicio.
- **Base de datos y login:** Supabase (PostgreSQL + Auth + Storage), conectado (proyecto `openacademy`, región São Paulo). Claves en `frontend/.env`.
- **Despliegue:** frontend en Vercel (Root Directory = `frontend`), publicado en https://openacademy-ten.vercel.app; cada push a `main` se publica solo. Backend en Render (plan gratis), aún sin publicar.
- **Futuro:** KaTeX para fórmulas, Phaser.js para el modo Aventura, Mercado Pago o Culqi para pagos (Perú), Capacitor si se quiere publicar en tiendas de apps.

## Estructura actual

```
CLAUDE.md                  este archivo
README.md
docs/PLAN.md               hoja de ruta por fases
docs/IDEAS_MATERIALES.md   ideas de materiales manipulativos virtuales
docs/SEGURIDAD.md          qué protege la app y qué falta cuidar
supabase/migrations/       SQL de las tablas (con Row Level Security); se pegan en el SQL Editor de Supabase
.github/dependabot.yml     avisos mensuales de librerías
frontend/
  public/                  favicon.svg, pwa-192x192.png, pwa-512x512.png, opi.svg (mascota Opi sin fondo)
  src/
    App.tsx                rutas (GamePage se carga aparte porque usa KaTeX)
    main.tsx
    styles/global.css      TODO el diseño (variables de marca en :root)
    components/MathText.tsx  texto con fórmulas KaTeX entre signos $ (ej. "La mitad de $\frac{3}{4}$")
    components/brand/      Mascot.tsx (Opi, moods: happy | sad | celebrate), Logo.tsx
    components/layout/     AppLayout, TopNav (escritorio), BottomNav (celular), navLinks.ts
    features/games/        catalog.ts (lista de todos los juegos y su tipo: quiz | match | order | truefalse | classify | domino | roulette), shuffle.ts
    features/games/quiz/   types.ts, demoQuizzes.ts (datos de prueba con pistas, errores típicos y solución)
    features/games/match/  types.ts, demoMatches.ts (plantilla Emparejar)
    features/games/order/  types.ts, demoOrders.ts (plantilla Ordenar pasos)
    features/games/truefalse/  types.ts, demoTrueFalse.ts (plantilla Verdadero o falso contra el tiempo)
    features/games/classify/   types.ts, demoClassify.ts (plantilla Clasificar)
    features/games/domino/     types.ts, demoDominoes.ts (plantilla Dominó)
    features/games/roulette/   types.ts, demoRoulettes.ts, Wheel.tsx (plantilla Ruleta)
    features/games/strategy/   list.ts (lista de juegos de estrategia, con pantalla propia; salen en Juegos, ranking y aulas), productGame.ts, make24.ts, race.ts y unknown.ts (lógica de cada juego, sin React)
    features/games/strategy/RaceTrack.tsx (pista de la carrera, solo o en grupo), ProductDuel.tsx (Cuatro en línea a distancia)
    features/games/TemplateGame.tsx  abre un juego de plantilla según su tipo (lo usan GamePage y RoomPage)
    features/rooms/round.ts  ronda de un reto: colores, avance de cada jugador y orden de llegada
    features/rooms/ChallengeGame.tsx  la parte que juega cada uno en un reto (salas y salón), GameSelect; Countdown.tsx
    features/rooms/items.ts  texto de cada pregunta de un reto y cuántos acertaron (tally, hardest); HardItems.tsx las muestra
    features/academy/      types.ts, courses.ts (Curso → Unidad → Clase, contenido de prueba), algebraUnit2.ts, algebraUnit3.ts
    features/teacher/      editorShared.tsx (partes comunes) y un editor por plantilla (Quiz, Match, TrueFalse, Order, Classify, Domino, Roulette)
    features/lab/          balance/ (balanza de ecuaciones), fractions/ (tiras), geoboard/ (geoplano)
    features/adventure/    data.ts (héroes y etapas), questions.ts (ejercicios al azar), storage.ts (avance en localStorage), useAdventure.ts (avance en la cuenta), Characters.tsx (dibujos SVG de héroes y monstruos)
    lib/supabase.ts        cliente de Supabase (null si faltan las variables de .env)
    lib/auth.tsx           sesión y perfil (AuthProvider, useAuth)
    lib/results.ts         useRecordGame: guarda resultado y XP con la función record_game
    lib/progress.ts        avance de la Academia (localStorage + tabla lesson_progress)
    lib/userGames.ts       juegos creados por docentes (tabla games): leer, buscar por código, convertir al formato del catálogo
    lib/sound.ts           efectos (play), música (useMusic) y preferencias de sonido, todo con Web Audio, sin archivos
    lib/confetti.ts        confetti() y celebrate(bien): final de cada juego
    lib/room.ts            useRoom: salas de retos con Supabase Realtime (validar siempre lo que llega con num y str)
    lib/salon.ts           reto del salón: el alumno escribe solo al docente (httpSend) y el docente avisa a todos
    lib/salonHistory.ts    retos del salón guardados (tabla salon_rounds): guardar, leer, borrar y progreso por alumno
    lib/csv.ts             descargar tablas para Excel
    lib/classrooms.ts      aulas: tipos y consultas (tablas classrooms, classroom_members, classroom_games)
    pages/                 HomePage, GamesPage, QuizPage, AcademyPage, ProfilePage, LoginPage,
                           LabPage, BalancePage, FractionStripsPage, GeoboardPage,
                           GamePage (portada: jugar solo o retar), RoomPage (/reto: sala de retos), SalonTeacherPage (/salon/docente: pantalla para proyectar) y SalonPage (/salon: celular del alumno), SalonHistoryPage (/docente/retos y /docente/retos/:id: historial del docente), MatchPage, OrderPage, TrueFalsePage, ClassifyPage, DominoPage, RoulettePage,
                           CoursePage, LessonPage, AcademyPracticePage (Academia), RankingPage,
                           TeacherPage (panel docente) y GameEditorPage (elige el editor según el tipo), AdminPage (roles),
                           TeacherClassroomsPage y TeacherClassroomPage (aulas del docente), MyClassroomsPage y ClassroomPage (aulas del alumno),
                           AdventurePage (mapa y héroes) y BattlePage (combate),
                           ProductGamePage (Cuatro en línea), Make24Page (Reto 24), RacePage (Carrera de respuestas), UnknownPuzzlePage (Puzle de la incógnita)
  vercel.json              rewrite para que funcionen las rutas de React Router
  vite.config.ts           manifest PWA (nombre, colores, iconos)
backend/
  src/index.ts             Express, CORS, JSON
  src/routes/health.ts     GET /api/health → { status: "ok" }
```

Comandos:

```bash
cd frontend && npm install && npm run dev     # http://localhost:5173
cd frontend && npm run build                   # compila y verifica tipos
cd backend && npm install && npm run dev       # http://localhost:3000/api/health
```

## Diseño (marca)

- **Nombre:** OpenAcademy. **Mascota:** Opi, un personaje redondo morado con birrete (provisional, Edgar puede cambiarla).
- **Estilo:** divertido tipo Duolingo o Kahoot (botones con relieve que se hunden al tocar, tarjetas redondeadas, colores vivos), con un toque épico (oscuro + dorado) solo en la sección Aventura. La Academia puede ser algo más sobria.
- **Colores:** morado `#6c4cf5` (principal), amarillo `#ffc93c`, verde `#22c55e` (correcto), rojo `#f43f5e` (incorrecto), noche `#1b1640` + dorado (Aventura).
- **Fuentes:** Fredoka (títulos) y Nunito (texto), desde Google Fonts.
- **Responsive:** en celular hay menú inferior; desde 768 px, menú superior y tarjetas en columnas. Diseña siempre primero para celular.
- No hay modo oscuro por ahora (se quitó a propósito).
- Usa clases y variables de `global.css`; no metas colores sueltos en los componentes.

## Reglas de trabajo

1. Avanza en **pasos pequeños que funcionen**. Al terminar cada paso, ejecuta `npm run build` y muestra el resultado (capturas en tamaño celular y escritorio cuando cambie algo visual).
2. Explica a Edgar qué hiciste y qué tiene que hacer él (crear cuentas, pegar claves, etc.), con pasos numerados.
3. **Nunca subas claves ni secretos** al repositorio. Usa `.env` (ignorado por git) y `.env.example` con los nombres de las variables.
4. Commits pequeños con mensajes en español.
5. Comentarios en el código: pocos y en español, solo donde aclaren algo.
6. Si una decisión cambia el plan (stack, estructura, alcance), pregúntale antes a Edgar.

## Créditos

- Pie de página (footer) en la web: "© OpenAcademy · Creado por Edgar Chura Humora".
- Campo `author` en los `package.json` y en el README.

## Siguiente paso inmediato

El código ya está en GitHub (`EdgarChuraHumora/openacademy`). Ver `docs/PLAN.md`, sección "Ahora". En resumen:
1. ~~Publicar en Vercel~~ y ~~conectar Supabase~~ (hecho). Falta probar la instalación PWA en el celular.
2. Configurar correos (SMTP) y volver a activar la confirmación por correo antes de tener alumnos reales.
3. Seguir con el resto de la Fase 1: quizzes en la base de datos, panel docente y ranking.

## Al crear o cambiar un juego

- Debe sentirse como juego: gana quien calcula y piensa mejor, no quien contesta un cuestionario con adornos (criterio de Edgar).
- Debe tener sonido: `play('ok', racha)`, `play('wrong')`, `useMusic(...)` y `celebrate(...)` al terminar.
- Debe poder jugarse solo y en reto: recibe `onFinish(aciertos, total, xp)` y `onProgress(aciertos, hechos, total)`; en un reto todos reciben lo mismo (usar `seeded(semilla)`) y no hay pistas.
- Debe avisar con `onItem(posición, acertó)` cada pregunta, antes de `onProgress`, y tener su texto en `itemLabels` (`features/rooms/items.ts`): así el docente ve qué costó más en el reto del salón.
