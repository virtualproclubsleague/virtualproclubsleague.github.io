-- VPCL award registry (2026-12-25). Didac decides TOTW/POTW/POTM/TOTS/POTS
-- privately in #admin and registers each appearance here. Each registered
-- appearance adds its stored ELO bonus once; deleting the row reverses it.
-- Public read exposes only the published record (no private note).
-- Idempotent: safe to run more than once.

create table if not exists public.vpcl_award_registry (
  id uuid primary key default gen_random_uuid(),
  award_type text not null check (award_type in ('TOTW','POTW','POTM','TOTS','POTS')),
  season text not null default 'VII',
  competition text not null,
  period_key text not null,          -- week Monday / YYYY-MM / matchday / 'season'
  matchday integer,
  award_date date not null default current_date,
  ea_id text not null,
  ea_id_norm text generated always as (lower(btrim(ea_id))) stored,
  club text,
  elo_bonus integer not null default 0 check (elo_bonus between -500 and 500),
  note text,                          -- private admin note, never public
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (award_type, season, competition, period_key, ea_id_norm)
);
alter table public.vpcl_award_registry enable row level security;
drop policy if exists "award registry admin all" on public.vpcl_award_registry;
create policy "award registry admin all" on public.vpcl_award_registry
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.vpcl_award_registry from anon;
grant select, insert, update, delete on public.vpcl_award_registry to authenticated;

-- Public palmarés view: published record only, private note excluded.
create or replace view public.vpcl_award_registry_public as
  select id, award_type, season, competition, period_key, matchday,
         award_date, ea_id, club, elo_bonus, created_at
  from public.vpcl_award_registry;
grant select on public.vpcl_award_registry_public to anon, authenticated;

-- Aggregated ELO bonus per player/season for the public ELO page.
create or replace function public.vpcl_award_elo_bonuses()
returns table (ea_id text, season text, total_bonus integer,
               totw integer, potw integer, potm integer, tots integer, pots integer)
language sql stable security definer set search_path = public as $$
  select ea_id, season, sum(elo_bonus)::integer,
    count(*) filter (where award_type='TOTW')::integer,
    count(*) filter (where award_type='POTW')::integer,
    count(*) filter (where award_type='POTM')::integer,
    count(*) filter (where award_type='TOTS')::integer,
    count(*) filter (where award_type='POTS')::integer
  from public.vpcl_award_registry group by ea_id, season;
$$;
revoke all on function public.vpcl_award_elo_bonuses() from public;
grant execute on function public.vpcl_award_elo_bonuses() to anon, authenticated, service_role;
