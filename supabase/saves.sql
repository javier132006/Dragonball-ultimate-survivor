-- =====================================================================
-- Guardado en la nube: una fila por jugador con su guardado completo.
-- Ejecútalo UNA VEZ en Supabase > SQL Editor (no borra nada de lo que ya tienes).
-- Cada jugador solo puede leer y escribir su propia fila (RLS).
-- =====================================================================
create table if not exists public.saves (
  id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  constraint saves_tamano check (pg_column_size(data) < 2000000)
);
alter table public.saves enable row level security;
drop policy if exists "leer mi guardado" on public.saves;
create policy "leer mi guardado" on public.saves for select to authenticated using (auth.uid() = id);
drop policy if exists "crear mi guardado" on public.saves;
create policy "crear mi guardado" on public.saves for insert to authenticated with check (auth.uid() = id);
drop policy if exists "cambiar mi guardado" on public.saves;
create policy "cambiar mi guardado" on public.saves for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
