-- VPCL manager club lineups. Run in Supabase SQL Editor.
create table if not exists public.club_lineups(
 club text primary key, formation text not null default '4-3-3',
 lineup jsonb not null default '[]'::jsonb,
 updated_by uuid references auth.users(id), updated_at timestamptz not null default now());
alter table public.club_lineups enable row level security;
create or replace function public.is_club_manager(p_club text) returns boolean
language sql stable security definer set search_path=public as $$
 select public.is_admin() or exists(select 1 from public.profiles
  where id=auth.uid() and role='Manager' and club=p_club and link_state='Approved');
$$;
drop policy if exists club_lineups_manager_all on public.club_lineups;
create policy club_lineups_manager_all on public.club_lineups for all
 using(public.is_club_manager(club)) with check(public.is_club_manager(club));
revoke all on public.club_lineups from anon,authenticated;
grant select,insert,update,delete on public.club_lineups to authenticated;
grant select,insert,update,delete on public.club_lineups to service_role;
notify pgrst,'reload schema';
