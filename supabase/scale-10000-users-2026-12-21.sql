-- VPCL scale to 10,000+ players (2026-12-21). Idempotent.
-- Run in Supabase SQL Editor (project vpcl). No user cap is set here:
-- Supabase Auth holds one account + one session per device for every
-- player at once; nothing in the schema limits accounts to one user.
-- These indexes keep profile lookups, the admin queue and club squads
-- fast with 10,000+ profiles / pre-created profiles.

create index if not exists profiles_role_idx
  on public.profiles (role);
create index if not exists profiles_link_state_idx
  on public.profiles (link_state);
create index if not exists profiles_club_idx
  on public.profiles (club);
create index if not exists profiles_created_at_idx
  on public.profiles (created_at);
create index if not exists profiles_ea_id_lower_idx
  on public.profiles (lower(ea_id));
create index if not exists profiles_vpcl_id_idx
  on public.profiles (vpcl_id);

create index if not exists player_placeholders_club_idx
  on public.player_placeholders (club);
create index if not exists player_placeholders_ea_id_norm_idx
  on public.player_placeholders (ea_id_norm);

-- Verification (read-only):
-- select count(*) as profiles from public.profiles;
-- select indexname from pg_indexes
--  where schemaname='public' and tablename in ('profiles','player_placeholders')
--  order by tablename,indexname;
