# Hoja de ruta de OpenAcademy

Marca cada casilla al terminarla y haz commit de este archivo para que el progreso quede registrado.

## Hecho

- [x] Estructura `frontend/` (React + TS + Vite + PWA) y `backend/` (Express + TS)
- [x] Diseño de marca OpenAcademy con la mascota Opi, responsive (celular y escritorio)
- [x] Pantallas: Inicio, Juegos (filtro Primaria/Secundaria), Quiz (feedback, estrellas, XP), Academia (cursos bloqueados), Perfil, Login (solo visual)
- [x] 4 quizzes de prueba en `frontend/src/features/games/quiz/demoQuizzes.ts`

## Ahora: Fase 1, MVP publicado

- [x] Subir a GitHub `EdgarChuraHumora/openacademy`
- [x] Footer con "© OpenAcademy · Creado por Edgar Chura Humora" y `author` en los package.json
- [x] Publicar el frontend en Vercel (Root Directory = `frontend`): https://openacademy-ten.vercel.app
- [ ] Probar la instalación PWA en el celular
- [x] Crear proyecto en Supabase; variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en `frontend/.env` y en Vercel
- [x] Registro, login, logout y recuperación de contraseña con Supabase Auth (falta configurar el envío de correos para alumnos)
- [x] Tabla `profiles` (nombre, rol, grado, nivel, xp, monedas, racha) con Row Level Security
- [x] Guardar el XP y las partidas al terminar cualquier juego o práctica; XP real en el encabezado y en Perfil; avance de la Academia en la cuenta
- [x] Tabla `games` en Supabase (una sola tabla con `content` en JSON para las 7 plantillas); los juegos publicados se leen desde ahí
- [ ] Pasar los juegos de prueba del código a la tabla (opcional: hoy conviven ambos)
- [x] Soporte de fórmulas con KaTeX en preguntas y respuestas
- [x] Panel docente básico (`/docente`): crear, editar, publicar y borrar quizzes; compartir con enlace o código de 6 letras
- [x] Editores de las 7 plantillas en el panel docente (`features/teacher/`)
- [x] Solicitud "Soy docente" y pantalla de administración (`/admin`) para aprobar docentes y cambiar roles
- [x] Retroalimentación por pregunta: pista progresiva antes de la solución y explicación del error típico al fallar

## Fase 2: Academia

- [x] Modelo Curso → Unidad → Clase (video de YouTube no listado + teoría + ejemplo resuelto + ejercicios) en `features/academy/`
- [ ] Primer curso completo (temario a definir con Edgar)
  - [x] Álgebra, 1.º de secundaria · Unidad 1: Ecuaciones de primer grado (4 clases + repaso; contenido provisional para que Edgar lo revise)
  - [x] Unidad 2: Problemas con ecuaciones (lenguaje algebraico, números, edades, compras; 4 clases + repaso, en `features/academy/algebraUnit2.ts`; provisional)
  - [x] Unidad 3: Proporcionalidad (razones y proporciones, directa, inversa, porcentajes; 4 clases + repaso, en `features/academy/algebraUnit3.ts`; provisional)
  - [ ] Grabar los videos y pegar su `videoId` en `features/academy/courses.ts`
- [x] Ejercicios resueltos paso a paso (comprender, planificar, resolver, comprobar)
- [x] Avance del alumno por clase y unidad (por ahora en el navegador, `lib/progress.ts`; pasar a Supabase)
- [x] Práctica de repaso al final de cada unidad
- [ ] Simulaciones de GeoGebra incrustadas en las clases (ver `IDEAS_MATERIALES.md`)
- [ ] Más grados de secundaria y pre-universitario

## Fase 2.5: Laboratorio (materiales virtuales)

- [x] Sección "Laboratorio" con manipulativos interactivos (ver `IDEAS_MATERIALES.md`), empezando por: tiras de fracciones, balanza de ecuaciones y geoplano
  - [x] Página del Laboratorio y balanza de ecuaciones (`/laboratorio/balanza`, 7 ecuaciones de práctica)
  - [x] Tiras de fracciones (`/laboratorio/fracciones`: 7 retos y modo Explorar para comparar)
  - [x] Geoplano (`/laboratorio/geoplano`: 7 retos y modo Libre con área, perímetro y nombre de la figura)

## Fase 3: Más juegos (plantillas tipo Wordwall)

- [x] Emparejar (fórmula ↔ resultado): 3 juegos de prueba en `features/games/match/demoMatches.ts`
- [x] Verdadero o falso contra el tiempo: 2 juegos de prueba en `features/games/truefalse/demoTrueFalse.ts`
- [x] Ordenar los pasos de una resolución: 3 juegos de prueba en `features/games/order/demoOrders.ts`
- [x] Dominó (cadena circular: cada ficha empieza con el resultado de la anterior): 3 juegos de prueba en `features/games/domino/demoDominoes.ts`
- [x] Clasificar (tocar el grupo de cada tarjeta, por ejemplo suceso seguro / probable / imposible)
- [x] Ruleta de ejercicios: 2 juegos de prueba en `features/games/roulette/demoRoulettes.ts`
- [x] Sonido en todos los juegos y la Aventura: efectos, fanfarria con confeti y música propia generada con código (`lib/sound.ts`: huayno-rock en la carrera, metal suave en los combates y un fondo tranquilo en los juegos de pensar), con botones 🎵 y 🔊 en el encabezado
- [x] Retos en grupo (`/reto`): sala con código de 4 letras, de 2 a 8 jugadores, para cualquier juego (también los de docentes); carrera con rivales en la pista y duelo de Cuatro en línea por turnos. Usa Supabase Realtime (`lib/room.ts`), sin tablas
- [x] Reto para todo el salón (`/salon/docente` para proyectar, `/salon` para los alumnos): código de 5 letras y QR, hasta 45 alumnos sin cuenta, tiempo límite, avance del salón en vivo, podio y resultados en Excel
- [x] Retos del salón guardados (`/docente/retos`, migración `0009_retos_salon.sql`): historial por aula, lo que más costó (también se repasa después del podio) y promedio y tendencia de cada alumno
- [x] Ranking semanal (XP de todos los juegos) y por juego (`/ranking`, función `leaderboard` en Supabase)
- [x] Ranking por aula (semanal, `classroom_leaderboard`)
- [x] Juegos de estrategia y acción (la matemática decide la jugada; ideas en `IDEAS_MATERIALES.md`, sección 2)
  - [x] Cuatro en línea de productos (`/juegos/cuatro-en-linea`, contra la computadora fácil o difícil, o dos jugadores; lógica en `features/games/strategy/productGame.ts`)
  - [x] Reto 24 (`/juegos/reto-24`: 5 retos de fácil a difícil, con deshacer y pista; `make24.ts`)
  - [x] Carrera de respuestas (`/juegos/carrera-de-respuestas`: 3 carriles, rocas, 20 puertas; tablas, sumas y restas, o enteros; `race.ts`)
  - [x] Puzle de la incógnita (`/juegos/puzle-incognita`: 12 niveles, estrellas según los movimientos; `unknown.ts`)

## Fase 4: Instituciones y docentes

- [x] Aulas (`0005_aulas.sql`): el docente crea un aula con código de 6 letras, los alumnos entran con el código o un enlace (`/aulas/unirse/CODIGO`)
- [x] El docente asigna juegos (propios o de OpenAcademy) y ve el mejor resultado de cada alumno en cada juego; descarga en CSV para Excel
- [x] Fecha límite opcional para cada juego asignado (`0006_fecha_limite.sql`): el alumno ve cuántos días le quedan y el docente ve quién entregó tarde o no entregó
- [x] Asignar clases y repasos de la Academia al aula (`0008_aulas_clases.sql`), con los mismos resultados, fechas límite y marca de "tarde" que los juegos
- [ ] Tablas `organizations` y `memberships` (institución con varios docentes)
- [ ] Reportes por competencia y por tema

## Fase 5: Aventura (RPG single player)

- [x] Primera versión (`/aventura`, hecha con React y CSS; Phaser.js queda para cuando haya mapa animado)
  - [x] 3 héroes: Numerón (Aritmética), Incógnita (Álgebra) y Compasia (Geometría); los dos últimos se desbloquean ganando etapas
  - [x] Mapa con 6 etapas y jefe final; cada etapa se abre al ganar la anterior; estrellas según la vida que queda
  - [x] Combate por turnos: cada ataque es un ejercicio generado al azar (`features/adventure/questions.ts`), 20 s por ejercicio, crítico si responde rápido, poder especial cada 3 aciertos
  - [x] El héroe sube de nivel (+10 % de vida y ataque) y la victoria suma XP a la cuenta
- [x] Avance de la Aventura en la cuenta (`0007_aventura.sql`); sin sesión sigue en el navegador y se pasa a la cuenta al iniciar sesión
- [x] 4.º héroe: Azaria (Estadística y Probabilidad: promedio, moda, mediana, rango y probabilidad); mapa de 9 etapas
- [x] Dibujos propios en SVG de los 4 héroes y los 9 monstruos (`features/adventure/Characters.tsx`, estilo de Opi)
- [x] Monedas por victoria y tienda de mejoras por héroe (+6 % de ataque o vida, hasta 5 de cada una)
- [ ] Inventario y objetos

## Fase 6: Pagos

- [ ] Planes: gratis, alumno premium, docente, institución
- [ ] Pasarela: Mercado Pago o Culqi (Perú); webhooks en el backend
- [ ] Contenido y límites según el plan
