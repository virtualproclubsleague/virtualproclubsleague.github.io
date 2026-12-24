-- VPCL club socials (Didac, 2026-12-25): Twitch, YouTube, TikTok,
-- Instagram and X on the public club profile, editable by the club's
-- own manager in #profile (Manager - My club) and by the admin for any
-- club in #admin. Run once in Supabase SQL Editor (project vpcl).
-- Idempotent: safe to run again.
-- Depends on: profiles, is_admin().
--
-- RLS: public read of the saved links; write only for the admin or the
-- approved Manager of that exact club. A manager of another club, a
-- player and the public cannot write. The website normalises @handles
-- to official URLs; the checks below also reject non-official domains
-- for direct API writes.

create table if not exists public.club_socials (
  club text primary key check (length(trim(club)) > 0),
  twitch text check (twitch is null or twitch ~ '^https://www\.twitch\.tv/[A-Za-z0-9_]{4,25}$'),
  youtube text check (youtube is null or youtube ~ '^https://www\.youtube\.com/(@[A-Za-z0-9._-]{3,30}|channel/[A-Za-z0-9_-]{10,40}|c/[A-Za-z0-9._-]{3,30}|user/[A-Za-z0-9._-]{3,30})$'),
  tiktok text check (tiktok is null or tiktok ~ '^https://www\.tiktok\.com/@[A-Za-z0-9._]{2,24}$'),
  instagram text check (instagram is null or instagram ~ '^https://www\.instagram\.com/[A-Za-z0-9._]{1,30}$'),
  x text check (x is null or x ~ '^https://x\.com/[A-Za-z0-9_]{1,15}$'),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

comment on table public.club_socials is
  'Official club social links (Twitch/YouTube/TikTok/Instagram/X), edited by the club manager or admin, shown on the public club profile.';

create or replace function public.vpcl_is_approved_manager(p_club text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'Manager' and club = p_club
      and link_state = 'Approved');
$$;

create or replace function public.club_socials_touch()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

drop trigger if exists club_socials_touch on public.club_socials;
create trigger club_socials_touch
  before insert or update on public.club_socials
  for each row execute function public.club_socials_touch();

alter table public.club_socials enable row level security;

drop policy if exists "club socials public read" on public.club_socials;
create policy "club socials public read"
  on public.club_socials for select
  using (true);

drop policy if exists "club socials manager insert" on public.club_socials;
create policy "club socials manager insert"
  on public.club_socials for insert to authenticated
  with check (public.is_admin() or public.vpcl_is_approved_manager(club));

drop policy if exists "club socials manager update" on public.club_socials;
create policy "club socials manager update"
  on public.club_socials for update to authenticated
  using (public.is_admin() or public.vpcl_is_approved_manager(club))
  with check (public.is_admin() or public.vpcl_is_approved_manager(club));

drop policy if exists "club socials manager delete" on public.club_socials;
create policy "club socials manager delete"
  on public.club_socials for delete to authenticated
  using (public.is_admin() or public.vpcl_is_approved_manager(club));

revoke all on public.club_socials from anon, authenticated;
grant select on public.club_socials to anon, authenticated;
grant insert, update, delete on public.club_socials to authenticated;
