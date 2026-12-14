-- YolNabız CrisisOps v3.0 Supabase Postgres + Realtime Schema
-- Supabase Dashboard -> SQL Editor içine yapıştırıp çalıştırın.

create table if not exists public.crisis_incidents (
  id uuid primary key default gen_random_uuid(),
  category text not null check (
    category in ('collapse', 'road_blocked', 'medical', 'fire_gas', 'shelter_need', 'flood_landslide')
  ),
  severity text not null check (severity in ('low', 'medium', 'high')),
  lifecycle text not null default 'reported' check (
    lifecycle in ('reported', 'verified', 'dispatched', 'in_progress', 'conflicted', 'resolved')
  ),
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 3 and 320),
  road text not null default 'Seçilen Konum',
  reporter text not null default 'Saha Bildirimi',
  lat double precision not null,
  lng double precision not null,
  hazard_radius_m integer not null default 220 check (hazard_radius_m between 50 and 1500),
  affected_count integer not null default 1 check (affected_count >= 0),
  confirmations integer not null default 1 check (confirmations >= 1),
  dispute_votes integer not null default 0 check (dispute_votes >= 0),
  assigned_unit_id text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 minutes'),
  resolved_at timestamptz
);

create table if not exists public.crisis_updates (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.crisis_incidents(id) on delete cascade,
  author text not null default 'Operatör',
  text text not null check (char_length(text) between 1 and 200),
  created_at timestamptz not null default now()
);

create index if not exists idx_crisis_active_expires
  on public.crisis_incidents (expires_at desc)
  where lifecycle <> 'resolved';

create index if not exists idx_crisis_updates_incident_created
  on public.crisis_updates (incident_id, created_at desc);

alter table public.crisis_incidents enable row level security;
alter table public.crisis_updates enable row level security;

drop policy if exists "crisis_select_public" on public.crisis_incidents;
create policy "crisis_select_public"
  on public.crisis_incidents for select
  to anon, authenticated
  using (true);

drop policy if exists "crisis_insert_public" on public.crisis_incidents;
create policy "crisis_insert_public"
  on public.crisis_incidents for insert
  to anon, authenticated
  with check (true);

drop policy if exists "crisis_update_public" on public.crisis_incidents;
create policy "crisis_update_public"
  on public.crisis_incidents for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "crisis_updates_select_public" on public.crisis_updates;
create policy "crisis_updates_select_public"
  on public.crisis_updates for select
  to anon, authenticated
  using (true);

drop policy if exists "crisis_updates_insert_public" on public.crisis_updates;
create policy "crisis_updates_insert_public"
  on public.crisis_updates for insert
  to anon, authenticated
  with check (true);

alter publication supabase_realtime add table public.crisis_incidents;
alter publication supabase_realtime add table public.crisis_updates;
