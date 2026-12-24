-- VPCL automatic EA match reporting (direct from EA, no third-party league site).
-- Run once in Supabase SQL Editor (Didac's project vpcl), then deploy
-- supabase/functions/ea-sync and schedule it (see ACTIVAR-EA-AUTO.md).
-- EA source: https://proclubs.ea.com/api/fc/clubs/matches
--   ?platform=common-gen5&clubIds=<EA club id>&matchType=friendlyMatch&maxResultCount=10
-- EA only returns the last 10 matches per type, so sync must run during/just
-- after the match window (22:00-23:00 Europe/Madrid) and store every match.

create table if not exists public.vpcl_fixtures (
  id uuid primary key default gen_random_uuid(),
  season text not null default 'VII',
  competition text not null default 'Premier',
  matchday text,
  scheduled_at timestamptz not null,
  home_club text not null,
  away_club text not null,
  home_ea_club_id text not null,
  away_ea_club_id text not null,
  platform text not null default 'common-gen5',
  ea_match_type text not null default 'friendlyMatch'
    check (ea_match_type in ('friendlyMatch','leagueMatch','playoffMatch')),
  status text not null default 'scheduled'
    check (status in ('scheduled','reported','confirmed','corrected','void','default')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (season, competition, scheduled_at, home_ea_club_id, away_ea_club_id)
);

create table if not exists public.vpcl_ea_matches (
  ea_match_id text primary key,
  fixture_id uuid references public.vpcl_fixtures(id) on delete set null,
  ea_timestamp timestamptz not null,
  ea_match_type text,
  home_club text,
  away_club text,
  home_ea_club_id text not null,
  away_ea_club_id text not null,
  ea_home_score int,
  ea_away_score int,
  home_dnf boolean not null default false,
  away_dnf boolean not null default false,
  -- Admin correction: when set, these win over EA and sync never overwrites them.
  override_home_score int,
  override_away_score int,
  override_status text check (override_status is null or override_status in
    ('reported','confirmed','corrected','void','default')),
  admin_note text,
  manual_locked boolean not null default false,
  raw jsonb not null,
  first_seen_at timestamptz not null default now(),
  synced_at timestamptz not null default now()
);
create index if not exists vpcl_ea_matches_fixture_idx on public.vpcl_ea_matches(fixture_id);
create index if not exists vpcl_ea_matches_time_idx on public.vpcl_ea_matches(ea_timestamp desc);
create unique index if not exists vpcl_ea_matches_one_per_fixture
  on public.vpcl_ea_matches(fixture_id) where fixture_id is not null;

create table if not exists public.vpcl_ea_match_players (
  ea_match_id text not null references public.vpcl_ea_matches(ea_match_id) on delete cascade,
  ea_club_id text not null,
  ea_player_id text not null,
  player_name text,
  position text,
  namespace text,
  rating numeric,
  goals int, assists int, shots int,
  passes_made int, pass_attempts int,
  tackles_made int, tackle_attempts int,
  red_cards int, man_of_the_match boolean,
  saves int, clean_sheets_def int, clean_sheets_gk int,
  seconds_played int,
  raw jsonb not null,
  primary key (ea_match_id, ea_club_id, ea_player_id)
);

create table if not exists public.vpcl_ea_sync_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running',
  fixtures_checked int not null default 0,
  clubs_queried int not null default 0,
  matches_stored int not null default 0,
  detail jsonb
);

alter table public.vpcl_fixtures enable row level security;
alter table public.vpcl_ea_matches enable row level security;
alter table public.vpcl_ea_match_players enable row level security;
alter table public.vpcl_ea_sync_runs enable row level security;

drop policy if exists "fixtures public read" on public.vpcl_fixtures;
create policy "fixtures public read" on public.vpcl_fixtures for select using (true);
drop policy if exists "fixtures admin write" on public.vpcl_fixtures;
create policy "fixtures admin write" on public.vpcl_fixtures
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ea matches public read" on public.vpcl_ea_matches;
create policy "ea matches public read" on public.vpcl_ea_matches for select using (true);
drop policy if exists "ea matches admin write" on public.vpcl_ea_matches;
create policy "ea matches admin write" on public.vpcl_ea_matches
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ea match players public read" on public.vpcl_ea_match_players;
create policy "ea match players public read" on public.vpcl_ea_match_players for select using (true);
drop policy if exists "ea match players admin write" on public.vpcl_ea_match_players;
create policy "ea match players admin write" on public.vpcl_ea_match_players
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ea sync runs admin read" on public.vpcl_ea_sync_runs;
create policy "ea sync runs admin read" on public.vpcl_ea_sync_runs
  for select using (public.is_admin());

-- Effective score/status view for the website (admin correction wins).
create or replace view public.vpcl_results as
select f.id as fixture_id, f.season, f.competition, f.matchday, f.scheduled_at,
       f.home_club, f.away_club, f.home_ea_club_id, f.away_ea_club_id,
       m.ea_match_id, m.ea_timestamp,
       coalesce(m.override_home_score, m.ea_home_score) as home_score,
       coalesce(m.override_away_score, m.ea_away_score) as away_score,
       m.ea_home_score, m.ea_away_score,
       coalesce(m.override_status, case when m.ea_match_id is null then f.status else 'reported' end) as status,
       m.admin_note, m.manual_locked, m.synced_at
from public.vpcl_fixtures f
left join public.vpcl_ea_matches m on m.fixture_id = f.id;

-- Example fixture given by Didac: Doom Reapers vs Golden Lions FC,
-- 18 Jan 2027 22:20 Europe/Madrid. EA club IDs verified from EA Clubs
-- members/stats already stored for Season VI (Doom Reapers 41941,
-- Golden Lions 30833). This is only the scheduled fixture, not a result.
insert into public.vpcl_fixtures
  (season, competition, matchday, scheduled_at, home_club, away_club,
   home_ea_club_id, away_ea_club_id)
values
  ('VII','Premier','J1', timestamptz '2027-01-18 22:20:00+01',
   'Doom Reapers','Golden Lions FC','41941','30833')
on conflict do nothing;
