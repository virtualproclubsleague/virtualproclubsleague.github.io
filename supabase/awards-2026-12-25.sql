-- VPCL automatic awards (Didac, 2026-12-25): TOTW, POTW, match MVP,
-- POTM, TOTS and derived leaders, from EA player ratings.
--
-- Normativa v2.1 point 10 (Premios y recompensas) covers individual
-- prizes for top scorer, top assistant and best goalkeeper of the
-- league -- in the five divisions -- and the same three in Copa VPCL
-- (Copa prizes lower), provided the competition is completed,
-- eligibility is met and statistics are validated; a prize is only
-- denied/modified/annulled by an express justified VPCL resolution.
-- The normativa does NOT mention TOTW/POTW/POTM/TOTS/MVP, rating
-- criteria, tie-breaks or minimums: those are VPCL sporting criteria
-- approved by Didac, shown on the website and correctable by the
-- admin (the correction below is that express resolution, marked
-- "corrected by admin" in public).
--
-- Eligibility (closed with Didac): only registered real players with
-- an ACCEPTED contract for that Season VII match count. No contract,
-- rejected/cancelled contract, historical bot (Season II-VI only) or
-- improper player can appear in any award. If a match has no EA
-- player stats, it scores nothing: ratings are never invented.
--
-- Privacy / visibility (Didac, 2026-12-25): awards are made and
-- managed ONLY in the admin panel and are visible ONLY to the admin
-- role. No public awards section or menu, and in the database too:
-- vpcl_award_player_stats() refuses anyone who is not admin and
-- vpcl_award_corrections can only be read by the admin (anon and
-- non-admin authenticated get nothing). Contracts stay private.
--
-- Run once in Supabase SQL Editor (project vpcl). Idempotent.
-- Depends on: vpcl_fixtures, vpcl_ea_matches, vpcl_ea_match_players,
-- profiles, is_admin(), and vpcl_callup_contracts (match-callups
-- SQL). The function body is plpgsql, so this file can be run before
-- the call-ups SQL: awards then simply stay inactive (the RPC errors
-- and the website shows its honest empty state) until contracts exist.

-- Admin corrections: one row per award key, wins over the automatic
-- calculation, removable to go back to automatic.
create table if not exists public.vpcl_award_corrections (
  award_key text primary key,
  ea_id text not null,
  club text,
  note text,
  corrected_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.vpcl_award_corrections enable row level security;

drop policy if exists "award corrections public read" on public.vpcl_award_corrections;
drop policy if exists "award corrections admin read" on public.vpcl_award_corrections;
create policy "award corrections admin read" on public.vpcl_award_corrections
  for select using (public.is_admin());
drop policy if exists "award corrections admin write" on public.vpcl_award_corrections;
create policy "award corrections admin write" on public.vpcl_award_corrections
  for all using (public.is_admin()) with check (public.is_admin());

revoke all on public.vpcl_award_corrections from anon, authenticated;
grant select, insert, update, delete on public.vpcl_award_corrections to authenticated;
grant select, insert, update, delete on public.vpcl_award_corrections to service_role;

-- Eligible per-match player stats for awards. A row exists only when
-- ALL of these hold for that fixture:
--   * fixture is Season VII, VPCL match only (friendlyMatch);
--   * EA reported the match and stored player stats with a rating;
--   * the player is a registered real profile (profile_id set);
--   * their contract for that fixture is accepted, for the club they
--     actually played for (EA club id matches the fixture side).
-- Clean sheet: EA clean_sheets_gk when present, otherwise the
-- opponent's effective score (manual admin result wins) is 0.
create or replace function public.vpcl_award_player_stats()
returns table (
  fixture_id uuid, season text, competition text, matchday text,
  scheduled_at timestamptz, home_club text, away_club text,
  club text, ea_id text, vpcl_id text,
  ea_position text, contract_position text,
  rating numeric, goals int, assists int, shots int,
  passes_made int, pass_attempts int,
  tackles_made int, tackle_attempts int,
  red_cards int, man_of_the_match boolean, saves int,
  clean_sheet boolean, seconds_played int
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Awards are visible only to the admin';
  end if;
  return query
  select f.id, f.season, f.competition, f.matchday, f.scheduled_at,
         f.home_club, f.away_club,
         c.club, pr.ea_id, pr.vpcl_id,
         p.position, c.position,
         p.rating, coalesce(p.goals, 0), coalesce(p.assists, 0),
         coalesce(p.shots, 0),
         coalesce(p.passes_made, 0), coalesce(p.pass_attempts, 0),
         coalesce(p.tackles_made, 0), coalesce(p.tackle_attempts, 0),
         coalesce(p.red_cards, 0), coalesce(p.man_of_the_match, false),
         coalesce(p.saves, 0),
         (coalesce(p.clean_sheets_gk, 0) > 0
          or (case when p.ea_club_id = f.home_ea_club_id
                   then coalesce(f.manual_away_score, m.override_away_score, m.ea_away_score)
                   else coalesce(f.manual_home_score, m.override_home_score, m.ea_home_score)
              end) = 0),
         p.seconds_played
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
    and pr.ea_id is not null;
end;
$$;
revoke all on function public.vpcl_award_player_stats() from public;
grant execute on function public.vpcl_award_player_stats() to authenticated, service_role;

comment on table public.vpcl_award_corrections is
  'Admin correction of an automatic award (award_key -> EA ID). Wins over the automatic calculation, marked corrected by admin, removable to return to automatic. Normativa v2.1 point 10: prizes only modified by express justified VPCL resolution.';
comment on function public.vpcl_award_player_stats() is
  'ADMIN ONLY award-eligible Season VII player stats: registered real player + accepted contract for that match + EA rating present. Refuses non-admin callers; contracts stay private.';

notify pgrst, 'reload schema';
