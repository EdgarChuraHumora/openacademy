-- OpenAcademy · retos del salón guardados: el docente ve el historial, qué costó más y cómo va cada alumno
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar todo este archivo → Run.
-- Los alumnos juegan sin cuenta: aquí solo quedan los apodos que escribieron. Cada docente ve
-- únicamente sus propios retos y puede borrarlos cuando quiera.

create table public.salon_rounds (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  classroom_id uuid references public.classrooms (id) on delete set null,
  round_key bigint not null, -- número de la ronda en la pantalla del docente: evita guardarla dos veces
  game_id text not null check (char_length(game_id) <= 80),
  title text not null check (char_length(title) between 1 and 120),
  -- [{name, score, total, fin, ms}] en orden de llegada
  results jsonb not null check (jsonb_typeof(results) = 'array' and jsonb_array_length(results) between 1 and 60),
  -- [{label, ok, bad}] cuántos acertaron y fallaron cada pregunta
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 100),
  played_at timestamptz not null default now(),
  unique (owner_id, round_key),
  check (pg_column_size(results) + pg_column_size(items) <= 60000)
);

create index salon_rounds_owner_idx on public.salon_rounds (owner_id, played_at desc);
create index salon_rounds_classroom_idx on public.salon_rounds (classroom_id);

alter table public.salon_rounds enable row level security;

revoke all on public.salon_rounds from anon, authenticated;
grant select, delete on public.salon_rounds to authenticated;
grant insert (classroom_id, round_key, game_id, title, results, items) on public.salon_rounds to authenticated;

create policy "El docente ve sus retos"
  on public.salon_rounds for select to authenticated
  using (owner_id = (select auth.uid()));

-- Solo docentes, a su nombre y en un aula suya (o sin aula)
create policy "El docente guarda sus retos"
  on public.salon_rounds for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (select public.is_teacher())
    and (classroom_id is null or (select public.owns_classroom(classroom_id)))
  );

create policy "El docente borra sus retos"
  on public.salon_rounds for delete to authenticated
  using (owner_id = (select auth.uid()));
