-- VPCL public player statistics by division (Didac, 2026-12-25):
-- top scorer, top assistant, best goalkeeper, most MVP and best
-- rating are PUBLIC for every Season VII division and Copa VPCL.
--
-- Season VII source is the VPCL website itself: fixtures created
-- on the website, results/player statistics read automatically
-- from EA, and only registered real players with an ACCEPTED
-- contract for that match. No EAFC Stats or external source is
-- used for Season VII.
--
-- This RPC is the only public opening. It returns aggregates
-- only: competition, EA ID, club and totals. It never returns
-- contracts, contacts, profile ids or VPCL IDs. TOTW/POTW/POTM/
-- TOTS and award corrections stay admin-only (awards SQL).
--
-- Run once in Supabase SQL Editor (project vpcl). Idempotent.
-- Depends on vpcl_fixtures, vpcl_ea_matches,
-- vpcl_ea_match_players, profiles and vpcl_callup_contracts.

create or replace function public.vpcl_public_player_stats()
returns table (
  season text,
  competition text,
  ea_id text,
  club text,
  matches bigint,
  goals bigint,
  assists bigint,
  saves bigint,
  clean_sheets bigint,
  gk_matches bigint,
  mvps bigint,
  avg_rating numeric,
  competition_matchdays bigint
)
language sql stable security definer set search_path = public as $$
  with eligible as (
    select
      f.id as fixture_id,
      f.competition,
      f.matchday,
      c.club,
      pr.ea_id,
      p.rating,
      coalesce(p.goals, 0) as goals,
      coalesce(p.assists, 0) as assists,
      coalesce(p.saves, 0) as saves,
      coalesce(p.red_cards, 0) as red_cards,
      coalesce(p.man_of_the_match, false) as man_of_the_match,
      upper(btrim(coalesce(p.position, c.position, ''))) as position,
      (coalesce(p.clean_sheets_gk, 0) > 0
       or (case when p.ea_club_id = f.home_ea_club_id
                then coalesce(f.manual_away_score, m.override_away_score, m.ea_away_score)
                else coalesce(f.manual_home_score, m.override_home_score, m.ea_home_score)
           end) = 0) as clean_sheet
    from public.vpcl_fixtures f
    join public.vpcl_ea_matches m on m.fixture_id = f.id
    join public.vpcl_ea_match_players p on p.ea_match_id = m.ea_match_id
    join public.vpcl_callup_contracts c
      on c.fixture_id = f.id
     and c.status = 'accepted'
     and c.profile_id is not null
     and lower(btrim(c.ea_id)) = lower(btrim(p.player_name))
     and ((c.club = f.home_club and p.ea_club_id = f.home_ea_club_id)
          or (c.club = f.away_club and p.ea_club_id = f.away_ea_club_id))
    join public.profiles pr on pr.id = c.profile_id
    where f.season = 'VII'
      and f.ea_match_type = 'friendlyMatch'
      and p.rating is not null
      and pr.ea_id is not null
  ),
  competition_days as (
    select competition,
           count(distinct matchday)::bigint as competition_matchdays
    from eligible
    group by competition
  ),
  ranked as (
    select e.*,
      row_number() over (
        partition by e.fixture_id
        order by e.rating desc, e.man_of_the_match desc,
                 e.goals desc, e.assists desc, e.red_cards asc,
                 lower(e.ea_id) asc
      ) as match_rank,
      d.competition_matchdays
    from eligible e
    join competition_days d on d.competition = e.competition
  )
  select
    'VII'::text,
    r.competition,
    r.ea_id,
    r.club,
    count(*)::bigint,
    sum(r.goals)::bigint,
    sum(r.assists)::bigint,
    sum(r.saves)::bigint,
    count(*) filter (
      where r.position in ('POR', 'GK', 'GOALKEEPER', '0')
        and r.clean_sheet
    )::bigint,
    count(*) filter (
      where r.position in ('POR', 'GK', 'GOALKEEPER', '0')
    )::bigint,
    count(*) filter (where r.match_rank = 1)::bigint,
    round(avg(r.rating), 4),
    max(r.competition_matchdays)::bigint
  from ranked r
  group by r.competition, r.ea_id, r.club;
$$;

revoke all on function public.vpcl_public_player_stats() from public;
grant execute on function public.vpcl_public_player_stats()
  to anon, authenticated, service_role;

comment on function public.vpcl_public_player_stats() is
  'PUBLIC Season VII player-statistic aggregates by division/Copa from the VPCL website: EA match data, registered player + accepted contract only. Returns EA ID, club and totals only; no contracts, contacts or VPCL IDs. TOTW/POTW/POTM/TOTS stay admin-only.';

notify pgrst, 'reload schema';
