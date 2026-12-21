-- VPCL private-data hardening (2026-12-21). Idempotent.
-- Run AFTER admin-mod-2026-12-21.sql in Supabase SQL Editor.
--
-- Security model:
-- * Browser -> Supabase is HTTPS/TLS. Supabase Postgres/Auth storage is
--   encrypted at rest by the platform; passwords are hashed by Supabase Auth
--   and are never stored in profiles or visible to Didac.
-- * No service_role/secret key is in the website. The publishable key is
--   public by design; RLS + column grants below are the protection.
-- * Didac (the only admin) is the ONLY person who can access other users'
--   email/phone/Discord/X/Instagram. A user can access only their own
--   contacts. Mods and anon cannot select private columns at all.
-- * Contacts move out of profiles into private_contacts (RLS own-or-admin),
--   then the old profile contact columns are emptied.

alter table public.profiles add column if not exists discord text;
alter table public.profiles add column if not exists twitter text;
alter table public.profiles add column if not exists instagram text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists situation text;
alter table public.profiles add column if not exists identity_type text not null default 'ea';
alter table public.profiles add column if not exists platform text;
alter table public.profiles add column if not exists platform_id text;
alter table public.profiles add column if not exists platform_state text not null default 'Not applicable';
alter table public.profiles add column if not exists player_bot_id text;
alter table public.profiles add column if not exists positions text[];
alter table public.profiles add column if not exists country text;
alter table public.profiles add column if not exists email_approved boolean not null default false;
alter table public.profiles add column if not exists email_approved_at timestamptz;

-- Platform values used by the live site.
alter table public.profiles drop constraint if exists profiles_platform_check;
alter table public.profiles add constraint profiles_platform_check
  check (platform is null or platform in ('PSN','Xbox','Steam','Origin','Epic','Nintendo'));

create table if not exists public.private_contacts (
  id uuid primary key references auth.users(id) on delete cascade,
  discord text,
  twitter text,
  instagram text,
  phone text,
  updated_at timestamptz not null default now()
);
alter table public.private_contacts enable row level security;

-- Migrate existing contacts, then empty the exposed copies in profiles.
insert into public.private_contacts (id,discord,twitter,instagram,phone,updated_at)
select id,discord,twitter,instagram,phone,now()
from public.profiles
where discord is not null or twitter is not null
   or instagram is not null or phone is not null
on conflict (id) do update set
  discord=coalesce(excluded.discord,public.private_contacts.discord),
  twitter=coalesce(excluded.twitter,public.private_contacts.twitter),
  instagram=coalesce(excluded.instagram,public.private_contacts.instagram),
  phone=coalesce(excluded.phone,public.private_contacts.phone),
  updated_at=now();
update public.profiles
set discord=null, twitter=null, instagram=null, phone=null
where discord is not null or twitter is not null
   or instagram is not null or phone is not null;

-- Private contacts: owner or Didac only. Explicitly NOT mods.
do $$
declare pol record;
begin
  for pol in select policyname from pg_policies
             where schemaname='public' and tablename='private_contacts'
  loop
    execute format('drop policy if exists %I on public.private_contacts', pol.policyname);
  end loop;
end $$;
create policy private_contacts_select_own_or_admin
  on public.private_contacts for select
  using (auth.uid()=id or public.is_admin());
create policy private_contacts_insert_own_or_admin
  on public.private_contacts for insert
  with check (auth.uid()=id or public.is_admin());
create policy private_contacts_update_own_or_admin
  on public.private_contacts for update
  using (auth.uid()=id or public.is_admin())
  with check (auth.uid()=id or public.is_admin());
create policy private_contacts_delete_own_or_admin
  on public.private_contacts for delete
  using (auth.uid()=id or public.is_admin());
revoke all on table public.private_contacts from anon, authenticated;
grant select, insert, update, delete on table public.private_contacts to authenticated;
grant select, insert, update, delete on table public.private_contacts to service_role;

-- Profiles RLS (own or staff rows; field trigger from admin-mod still applies).
alter table public.profiles enable row level security;
drop policy if exists profiles_select_own_or_staff on public.profiles;
create policy profiles_select_own_or_staff on public.profiles for select
  using (auth.uid()=id or public.is_staff());
drop policy if exists profiles_insert_own_pending on public.profiles;
create policy profiles_insert_own_pending on public.profiles for insert
  with check (auth.uid()=id and role='Player'
              and link_state='Pending approval' and email_approved=false);
drop policy if exists profiles_update_own_or_staff on public.profiles;
create policy profiles_update_own_or_staff on public.profiles for update
  using (auth.uid()=id or public.is_staff())
  with check (auth.uid()=id or public.is_staff());
drop policy if exists profiles_delete_admin_only on public.profiles;
create policy profiles_delete_admin_only on public.profiles for delete
  using (public.is_admin() and auth.uid()<>id);

-- Column grants: authenticated can never SELECT email/phone/contacts from
-- profiles, even with a hand-written REST request. Email may be inserted /
-- updated (trigger restricts who), but only Didac can read it, via RPC below.
revoke all on table public.profiles from anon, authenticated;
grant select (
  id,vpcl_id,ea_id,club,bot_id,ea_stats,role,link_state,created_at,
  situation,identity_type,platform,platform_id,platform_state,player_bot_id,
  positions,country,email_approved,email_approved_at
) on public.profiles to authenticated;
grant insert (
  id,email,vpcl_id,ea_id,club,bot_id,ea_stats,role,link_state,
  situation,identity_type,platform,platform_id,platform_state,player_bot_id,
  positions,country,email_approved,email_approved_at
) on public.profiles to authenticated;
grant update (
  email,vpcl_id,ea_id,club,bot_id,ea_stats,role,link_state,
  situation,identity_type,platform,platform_id,platform_state,player_bot_id,
  positions,country,email_approved,email_approved_at
) on public.profiles to authenticated;
grant delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.profiles to service_role;

-- The only route to other users' private data: Didac/admin only.
create or replace function public.admin_private_data()
returns table (
  id uuid, email text, discord text, twitter text,
  instagram text, phone text
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only Didac (admin) can access private data';
  end if;
  return query
    select p.id, p.email, c.discord, c.twitter, c.instagram, c.phone
    from public.profiles p
    left join public.private_contacts c on c.id=p.id;
end;
$$;
revoke all on function public.admin_private_data() from public, anon;
grant execute on function public.admin_private_data() to authenticated;

-- Placeholders: never expose claimed_by (auth UUID) to anon/authenticated.
alter table public.player_placeholders enable row level security;
alter table public.club_placeholders enable row level security;
revoke all on table public.player_placeholders, public.club_placeholders
  from anon, authenticated;
grant select (
  bot_id,vpcl_id,ea_id,club,ea_club_id,positions,ea_stats,source,
  claimed_at,created_at,updated_at
) on public.player_placeholders to anon, authenticated;
grant insert (
  bot_id,vpcl_id,ea_id,club,ea_club_id,positions,ea_stats,source
) on public.player_placeholders to authenticated;
grant update (
  vpcl_id,ea_id,club,ea_club_id,positions,ea_stats,source,updated_at
) on public.player_placeholders to authenticated;
grant delete on table public.player_placeholders to authenticated;
grant select (bot_id,club,claimed_at,created_at)
  on public.club_placeholders to anon, authenticated;
grant insert (bot_id,club) on public.club_placeholders to authenticated;
grant update (club) on public.club_placeholders to authenticated;
grant delete on table public.club_placeholders to authenticated;
grant select, insert, update, delete
  on table public.player_placeholders, public.club_placeholders to service_role;

-- Verification (read-only; run manually):
-- select count(*) as admins from public.profiles where role='admin'; -- 1
-- select has_column_privilege('authenticated','public.profiles','email','select') as auth_can_select_email,
--        has_column_privilege('authenticated','public.profiles','phone','select') as auth_can_select_phone,
--        has_table_privilege('anon','public.profiles','select') as anon_can_select_profiles,
--        has_table_privilege('anon','public.private_contacts','select') as anon_can_select_contacts;
--   -- all must be false
-- select policyname,cmd,qual,with_check from pg_policies
--  where schemaname='public'
--    and tablename in ('profiles','private_contacts','player_placeholders','club_placeholders')
--  order by tablename,policyname;
