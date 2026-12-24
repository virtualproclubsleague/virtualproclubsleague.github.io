-- VPCL manual results (Didac, 2026-12-25): the admin can enter or change
-- any fixture result by hand -- draws included (2-2, 0-0) -- even when EA
-- never reports the match. The manual result lives on the fixture itself,
-- wins over the EA-match correction and over the EA score, and the EA sync
-- never overwrites it (EA player stats can still be stored if EA later
-- reports the match). Run once in Supabase SQL Editor (project vpcl).
-- Idempotent: safe to run again. RLS is unchanged: public read,
-- admin-only write (existing "fixtures public read" / "fixtures admin
-- write" policies already cover the new columns).

alter table public.vpcl_fixtures
  add column if not exists manual_home_score int,
  add column if not exists manual_away_score int,
  add column if not exists manual_status text,
  add column if not exists manual_note text,
  add column if not exists manual_locked boolean not null default false,
  add column if not exists manual_updated_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conname = 'vpcl_fixtures_manual_scores_nonneg'
                   and conrelid = 'public.vpcl_fixtures'::regclass) then
    alter table public.vpcl_fixtures
      add constraint vpcl_fixtures_manual_scores_nonneg
      check ((manual_home_score is null or manual_home_score >= 0)
         and (manual_away_score is null or manual_away_score >= 0));
  end if;

  if not exists (select 1 from pg_constraint
                 where conname = 'vpcl_fixtures_manual_scores_pair'
                   and conrelid = 'public.vpcl_fixtures'::regclass) then
    alter table public.vpcl_fixtures
      add constraint vpcl_fixtures_manual_scores_pair
      check ((manual_home_score is null) = (manual_away_score is null));
  end if;

  if not exists (select 1 from pg_constraint
                 where conname = 'vpcl_fixtures_manual_status_check'
                   and conrelid = 'public.vpcl_fixtures'::regclass) then
    alter table public.vpcl_fixtures
      add constraint vpcl_fixtures_manual_status_check
      check (manual_status is null or manual_status in
        ('reported','confirmed','corrected','void','default'));
  end if;

  if not exists (select 1 from pg_constraint
                 where conname = 'vpcl_fixtures_manual_locked_needs_score'
                   and conrelid = 'public.vpcl_fixtures'::regclass) then
    alter table public.vpcl_fixtures
      add constraint vpcl_fixtures_manual_locked_needs_score
      check (not manual_locked or manual_home_score is not null);
  end if;
end $$;

comment on column public.vpcl_fixtures.manual_home_score is
  'Admin-entered home score (draws included). Wins over EA; sync never overwrites.';
comment on column public.vpcl_fixtures.manual_away_score is
  'Admin-entered away score (draws included). Wins over EA; sync never overwrites.';

-- Effective score/status view for the website.
-- Priority: manual fixture result > EA-match admin correction > EA score.
-- Existing columns keep their order; manual fields are appended at the end.
create or replace view public.vpcl_results as
select f.id as fixture_id, f.season, f.competition, f.matchday, f.scheduled_at,
       f.home_club, f.away_club, f.home_ea_club_id, f.away_ea_club_id,
       m.ea_match_id, m.ea_timestamp,
       coalesce(f.manual_home_score, m.override_home_score, m.ea_home_score) as home_score,
       coalesce(f.manual_away_score, m.override_away_score, m.ea_away_score) as away_score,
       m.ea_home_score, m.ea_away_score,
       coalesce(f.manual_status, m.override_status,
                case when m.ea_match_id is null then f.status else 'reported' end) as status,
       coalesce(f.manual_note, m.admin_note) as admin_note,
       (f.manual_locked or coalesce(m.manual_locked, false)) as manual_locked,
       m.synced_at,
       f.manual_home_score, f.manual_away_score, f.manual_status,
       f.manual_note, f.manual_locked as fixture_manual_locked,
       f.manual_updated_at,
       (f.manual_home_score is not null and f.manual_away_score is not null)
         as is_manual_result,
       m.override_home_score, m.override_away_score, m.override_status
from public.vpcl_fixtures f
left join public.vpcl_ea_matches m on m.fixture_id = f.id;

grant select on public.vpcl_results to anon, authenticated;
