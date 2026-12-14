-- YolNabız v2.0 Supabase Postgres + Realtime Schema
-- Supabase Dashboard -> SQL Editor içine yapıştırıp çalıştırın.

create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('accident', 'traffic', 'roadwork', 'hazard', 'police', 'weather')),
  severity text not null check (severity in ('low', 'medium', 'high')),
  description text not null check (char_length(description) between 3 and 240),
  road text not null default 'Seçilen Konum',
  reporter text not null default 'Anonim',
  lat double precision not null,
  lng double precision not null,
  confirmations integer not null default 1 check (confirmations >= 1),
  resolved boolean not null default false,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '60 minutes')
);

create table if not exists public.incident_updates (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  author text not null default 'Kullanıcı',
  text text not null check (char_length(text) between 1 and 160),
  created_at timestamptz not null default now()
);

-- Indexes for active incident queries and update timelines
create index if not exists idx_incidents_active_expires
  on public.incidents (expires_at desc)
  where resolved = false;

create index if not exists idx_incident_updates_incident_created
  on public.incident_updates (incident_id, created_at desc);

-- Row Level Security (public classroom/community demo policies)
alter table public.incidents enable row level security;
alter table public.incident_updates enable row level security;

drop policy if exists "incidents_select_public" on public.incidents;
create policy "incidents_select_public"
  on public.incidents for select
  to anon, authenticated
  using (true);

drop policy if exists "incidents_insert_public" on public.incidents;
create policy "incidents_insert_public"
  on public.incidents for insert
  to anon, authenticated
  with check (true);

drop policy if exists "incidents_update_public" on public.incidents;
create policy "incidents_update_public"
  on public.incidents for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "updates_select_public" on public.incident_updates;
create policy "updates_select_public"
  on public.incident_updates for select
  to anon, authenticated
  using (true);

drop policy if exists "updates_insert_public" on public.incident_updates;
create policy "updates_insert_public"
  on public.incident_updates for insert
  to anon, authenticated
  with check (true);

-- Enable Realtime replication
alter publication supabase_realtime add table public.incidents;
alter publication supabase_realtime add table public.incident_updates;
