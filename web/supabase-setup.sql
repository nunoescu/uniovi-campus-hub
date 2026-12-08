-- ============================================================
-- CAMPUS FÍSICA UNIOVI - Configuración de Supabase
-- Ejecuta este script en Supabase Dashboard → SQL Editor → RUN
-- ============================================================

-- 1. Tabla de sincronización de datos y preferencias del usuario
create table if not exists public.user_app_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Índice para consultas rápidas
create index if not exists user_app_data_updated_at_idx on public.user_app_data (updated_at desc);

-- 2. Habilitar Row Level Security (RLS)
alter table public.user_app_data enable row level security;

-- 3. Políticas de seguridad estrictas (solo el propio usuario accede a sus datos)
drop policy if exists "Users can view own data" on public.user_app_data;
create policy "Users can view own data"
  on public.user_app_data for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own data" on public.user_app_data;
create policy "Users can insert own data"
  on public.user_app_data for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own data" on public.user_app_data;
create policy "Users can update own data"
  on public.user_app_data for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own data" on public.user_app_data;
create policy "Users can delete own data"
  on public.user_app_data for delete
  using (auth.uid() = user_id);
