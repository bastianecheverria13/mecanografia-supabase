-- Duelo de Teclas: esquema
create table public.rooms (
  code text primary key check (code ~ '^[A-Z]{4}$'),
  host_id uuid not null default auth.uid(),
  status text not null default 'lobby' check (status in ('lobby','playing','done')),
  round int not null default 0,
  phrase text,
  started_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.players (
  id uuid not null default auth.uid(),
  room text not null references public.rooms(code) on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  created_at timestamptz not null default now(),
  primary key (id, room)
);

create table public.results (
  id bigint generated always as identity primary key,
  room text not null references public.rooms(code) on delete cascade,
  round int not null,
  player_id uuid not null default auth.uid(),
  name text not null,
  ms int not null check (ms > 1000),
  wpm int not null check (wpm between 1 and 300),
  created_at timestamptz not null default now(),
  unique (room, round, player_id)
);

alter table public.rooms enable row level security;
alter table public.players enable row level security;
alter table public.results enable row level security;

create policy "rooms visibles" on public.rooms for select to authenticated using (true);
create policy "crear sala propia" on public.rooms for insert to authenticated with check (host_id = (select auth.uid()));
create policy "host controla su sala" on public.rooms for update to authenticated
  using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));

create policy "players visibles" on public.players for select to authenticated using (true);
create policy "unirse como uno mismo" on public.players for insert to authenticated with check (id = (select auth.uid()));
create policy "editar mi nombre" on public.players for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "results visibles" on public.results for select to authenticated using (true);
create policy "guardar mi resultado" on public.results for insert to authenticated with check (
  player_id = (select auth.uid())
  and exists (select 1 from public.rooms r where r.code = results.room and r.status = 'playing' and r.round = results.round)
);

create index on public.players (room);
create index on public.results (room, round);

alter publication supabase_realtime add table public.rooms, public.players, public.results;
