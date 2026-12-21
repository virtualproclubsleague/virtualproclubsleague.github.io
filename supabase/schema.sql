-- VPCL accounts schema. Run once in Supabase SQL Editor (Didac's project).
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  vpcl_id text unique,
  ea_id text,
  club text,
  bot_id text,
  ea_stats jsonb,
  role text not null default 'Player' check (role in ('Player','Manager','admin')),
  link_state text not null default 'Pending approval'
    check (link_state in ('Pending approval','Approved','Rejected')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select
  using (auth.uid() = id or public.is_admin());
drop policy if exists "own profile insert" on public.profiles;
create policy "own profile insert" on public.profiles for insert
  with check (auth.uid() = id and role = 'Player' and link_state = 'Pending approval');
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles for update
  using (auth.uid() = id or public.is_admin())
  with check (public.is_admin() or (auth.uid() = id and role = 'Player'));

-- Bot/placeholder club accounts: one claimable placeholder per VPCL club.
create table if not exists public.club_placeholders (
  bot_id text primary key,
  club text not null unique,
  claimed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.club_placeholders enable row level security;
drop policy if exists "placeholders public read" on public.club_placeholders;
create policy "placeholders public read" on public.club_placeholders for select using (true);
drop policy if exists "placeholders admin write" on public.club_placeholders;
create policy "placeholders admin write" on public.club_placeholders
  for all using (public.is_admin()) with check (public.is_admin());

-- After Didac registers on the site, make him the only admin (run once):
-- update public.profiles set role='admin', link_state='Approved'
-- where email = 'vpcl.espana@gmail.com';

-- A player must never approve their own EA link or change their own role.
-- RLS WITH CHECK cannot compare old vs new, so enforce it with a trigger.
create or replace function public.protect_profile_privileges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() is null in the SQL Editor / service role: that is Didac
  -- running the one-time admin promotion below, so allow it.
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if new.role is distinct from old.role
     or new.link_state is distinct from old.link_state
     or new.vpcl_id is distinct from old.vpcl_id
     or new.bot_id is distinct from old.bot_id
     or new.email is distinct from old.email then
    raise exception 'Only the admin can change role, link state or VPCL ID';
  end if;
  -- Changing EA ID or club sends the link back to pending approval.
  if new.ea_id is distinct from old.ea_id
     or new.club is distinct from old.club then
    new.link_state := 'Pending approval';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_privileges on public.profiles;
create trigger protect_profile_privileges
  before update on public.profiles
  for each row execute function public.protect_profile_privileges();

-- Fix 2026-12-20: a player's VPCL ID must be their own, never the club/bot ID.
-- Run this whole file again in SQL Editor to apply to existing rows.
update public.profiles
set bot_id = case when role = 'Manager' then coalesce(bot_id, vpcl_id) else null end,
    vpcl_id = 'VPCL-' || upper(substr(md5(id::text || email), 1, 6))
where vpcl_id is null or vpcl_id like 'VPCL-BOT-%';
update public.profiles set bot_id = null where role <> 'Manager' and bot_id is not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_vpcl_id_is_player_id') then
    alter table public.profiles
      add constraint profiles_vpcl_id_is_player_id
      check (vpcl_id is null or (vpcl_id like 'VPCL-%' and vpcl_id not like 'VPCL-BOT-%'));
  end if;
end $$;

-- Optional player contacts (2026-12-20). Run in Supabase SQL Editor:
alter table public.profiles add column if not exists discord text;
alter table public.profiles add column if not exists twitter text;
alter table public.profiles add column if not exists instagram text;
alter table public.profiles add column if not exists phone text;

-- Player EA ID vs club (2026-12-20). ea_id is always the player's own EA ID.
-- Club is optional: a player looking for a club has no club assigned/shown.
-- Run in Supabase SQL Editor:
alter table public.profiles add column if not exists situation text
  check (situation is null or situation in ('Looking for a club','I already have a club','Just registering'));
update public.profiles
set club = null, ea_stats = null
where situation is not null and situation <> 'I already have a club' and role <> 'Manager';

-- =====================================================================
-- Player bot accounts + platform IDs (2026-12-20). Run in SQL Editor.
-- Every EA Clubs player has a bot/placeholder account waiting here.
-- Registering with that exact EA ID/gamertag assigns (claims) it.
-- Players who have not played Clubs yet register with a PSN/Xbox/Steam/
-- Origin ID: platform_state stays 'Pending verification' until the admin
-- verifies it manually. There is NO automatic platform verification.
-- =====================================================================
alter table public.profiles add column if not exists identity_type text
  not null default 'ea' check (identity_type in ('ea','platform'));
alter table public.profiles add column if not exists platform text
  check (platform is null or platform in ('PSN','Xbox','Steam','Origin'));
alter table public.profiles add column if not exists platform_id text;
alter table public.profiles add column if not exists platform_state text
  not null default 'Not applicable'
  check (platform_state in ('Not applicable','Pending verification','Verified','Rejected'));
alter table public.profiles add column if not exists player_bot_id text;
update public.profiles set platform_state='Pending verification'
  where identity_type='platform' and platform_state='Not applicable';
-- One account per platform ID and per claimed player bot.
create unique index if not exists profiles_platform_id_unique
  on public.profiles (platform, lower(btrim(platform_id)))
  where platform_id is not null;
create unique index if not exists profiles_player_bot_unique
  on public.profiles (player_bot_id) where player_bot_id is not null;
-- One account per EA ID (skipped with a notice if old duplicates exist;
-- the admin then merges them manually).
do $$ begin
  create unique index if not exists profiles_ea_id_unique
    on public.profiles (lower(btrim(ea_id))) where ea_id is not null;
exception when others then
  raise notice 'profiles_ea_id_unique not created (duplicate EA IDs?): %', sqlerrm;
end $$;

create table if not exists public.player_placeholders (
  bot_id text primary key check (bot_id like 'VPCL-BOT-%'),
  vpcl_id text not null unique
    check (vpcl_id like 'VPCL-%' and vpcl_id not like 'VPCL-BOT-%'),
  ea_id text not null,
  ea_id_norm text generated always as (lower(btrim(ea_id))) stored unique,
  club text,
  ea_club_id text,
  positions text[],
  ea_stats jsonb,
  source text not null default 'EA Clubs Ratings / EAFC Stats',
  claimed_by uuid unique references auth.users(id) on delete restrict,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.player_placeholders enable row level security;
drop policy if exists "player placeholders public read" on public.player_placeholders;
create policy "player placeholders public read" on public.player_placeholders
  for select using (true);
drop policy if exists "player placeholders admin write" on public.player_placeholders;
create policy "player placeholders admin write" on public.player_placeholders
  for all using (public.is_admin()) with check (public.is_admin());

-- Seed one row per EA player (admin/SQL Editor only). Example shape:
-- insert into public.player_placeholders
--   (bot_id, vpcl_id, ea_id, club, ea_club_id, ea_stats)
-- values ('VPCL-BOT-XXXXX','VPCL-XXXXXX','exact gamertag','Club name','41941',null)
-- on conflict (ea_id_norm) do update
--   set club=excluded.club, ea_club_id=excluded.ea_club_id,
--       ea_stats=excluded.ea_stats, updated_at=now()
--   where public.player_placeholders.claimed_by is null;

-- Claim: only the signed-in owner of a profile whose EA ID matches the
-- placeholder exactly can claim it, and only while it is unclaimed.
-- Assigns the bot account to that profile (VPCL ID, club unless the player
-- is looking for a club, EA stats). Link still needs admin approval.
create or replace function public.claim_player_placeholder(p_bot_id text)
returns public.player_placeholders
language plpgsql security definer set search_path = public as $$
declare
  ph public.player_placeholders;
  pr public.profiles;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select * into ph from public.player_placeholders
    where bot_id = p_bot_id for update;
  if not found then raise exception 'Player bot account not found'; end if;
  if ph.claimed_by is not null and ph.claimed_by <> auth.uid() then
    raise exception 'Player bot account already claimed by another account and cannot be claimed again';
  end if;
  if exists (select 1 from public.player_placeholders
             where claimed_by = auth.uid() and bot_id <> p_bot_id) then
    raise exception 'This account already has a claimed player bot account';
  end if;
  select * into pr from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'Profile not found'; end if;
  if pr.player_bot_id is not null and pr.player_bot_id <> p_bot_id then
    raise exception 'This account already has a claimed player bot account';
  end if;
  if pr.ea_id is null or lower(btrim(pr.ea_id)) <> ph.ea_id_norm then
    raise exception 'EA ID does not match this player bot account';
  end if;
  perform set_config('vpcl.claiming_bot','1',true);
  update public.profiles set
    player_bot_id = ph.bot_id,
    vpcl_id = ph.vpcl_id,
    club = case when situation = 'I already have a club' or role = 'Manager'
                then coalesce(club, ph.club) else club end,
    ea_stats = coalesce(ea_stats, ph.ea_stats)
  where id = auth.uid();
  update public.player_placeholders
    set claimed_by = auth.uid(), claimed_at = coalesce(claimed_at, now()),
        updated_at = now()
  where bot_id = p_bot_id and (claimed_by is null or claimed_by = auth.uid())
  returning * into ph;
  if not found then
    raise exception 'Player bot account already claimed by another account and cannot be claimed again';
  end if;
  return ph;
end;
$$;
revoke all on function public.claim_player_placeholder(text) from public, anon;
grant execute on function public.claim_player_placeholder(text) to authenticated;

-- Protect the new fields: a player cannot self-verify a platform ID,
-- change their claimed bot, or switch identity; changing platform ID
-- sends it back to pending verification. The claim RPC (flag above) and
-- the admin/SQL Editor may assign the bot/VPCL ID.
create or replace function public.protect_profile_privileges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin()
     or coalesce(current_setting('vpcl.claiming_bot', true),'') = '1' then
    return new;
  end if;
  if new.role is distinct from old.role
     or new.link_state is distinct from old.link_state
     or new.vpcl_id is distinct from old.vpcl_id
     or new.bot_id is distinct from old.bot_id
     or new.player_bot_id is distinct from old.player_bot_id
     or new.identity_type is distinct from old.identity_type
     or new.platform_state is distinct from old.platform_state
     or new.email is distinct from old.email then
    raise exception 'Only the admin can change role, link state, VPCL ID, bot account or verification';
  end if;
  if new.ea_id is distinct from old.ea_id
     or new.club is distinct from old.club then
    new.link_state := 'Pending approval';
  end if;
  if new.platform is distinct from old.platform
     or new.platform_id is distinct from old.platform_id then
    new.platform_state := 'Pending verification';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_privileges on public.profiles;
create trigger protect_profile_privileges
  before update on public.profiles
  for each row execute function public.protect_profile_privileges();

-- One-time claim lock (2026-12-20): once claimed, a player bot can never
-- be unclaimed or transferred to another account (admin/SQL Editor only).
-- Run this block (and the updated claim RPC above) in Supabase SQL Editor.
alter table public.player_placeholders
  drop constraint if exists player_placeholders_claimed_by_fkey;
alter table public.player_placeholders
  add constraint player_placeholders_claimed_by_fkey
  foreign key (claimed_by) references auth.users(id) on delete restrict;
create or replace function public.protect_player_bot_claim()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if old.claimed_by is not null
     and (new.claimed_by is distinct from old.claimed_by
          or new.claimed_at is distinct from old.claimed_at) then
    raise exception 'Player bot account already claimed and cannot be claimed again';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_player_bot_claim on public.player_placeholders;
create trigger protect_player_bot_claim
  before update on public.player_placeholders
  for each row execute function public.protect_player_bot_claim();

-- Player positions/country (2026-12-21)
alter table public.profiles add column if not exists positions text[];
alter table public.profiles add column if not exists country text;
update public.profiles set positions=array['MI','MD','DC'], country='Spain' where email='aquatv64@gmail.com';


-- =====================================================================
-- Staff roles migration 2026-12-21 (same as admin-mod-2026-12-21.sql)
-- =====================================================================
-- VPCL staff roles (2026-12-21): Didac is the ONLY admin.
-- Mods can approve/reject registrations and edit ordinary profile data.
-- Mods cannot change roles, VPCL IDs, emails, bot assignments, delete
-- profiles/placeholders, edit placeholders, or edit Didac. RLS + trigger
-- enforce this even if someone calls the REST API directly.
-- Idempotent: safe to run again in Supabase SQL Editor.

alter table public.profiles add column if not exists positions text[];
alter table public.profiles add column if not exists country text;
alter table public.profiles add column if not exists email_approved boolean not null default false;
alter table public.profiles add column if not exists email_approved_at timestamptz;
alter table public.player_placeholders add column if not exists positions text[];
alter table public.player_placeholders add column if not exists country text;

-- Allow Mod role.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('Player','Manager','Mod','admin'));

-- Didac sole admin; anyone else previously admin becomes Mod.
update public.profiles set role='Mod' where role='admin' and lower(email)<>'aquatv64@gmail.com';
update public.profiles
set role='admin', link_state='Approved', email_approved=true,
    email_approved_at=coalesce(email_approved_at, now())
where lower(email)='aquatv64@gmail.com';
create unique index if not exists profiles_single_admin
  on public.profiles ((role)) where role='admin';

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id=auth.uid() and role='admin' and lower(email)='aquatv64@gmail.com'
  );
$$;
create or replace function public.is_mod() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id=auth.uid() and role='Mod');
$$;
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_mod();
$$;

-- Every auth signup gets a visible pending profile immediately, so staff
-- can see/approve the email registration before first sign-in. The website
-- merges the player's registration details into this row after confirmation.
create or replace function public.handle_new_vpcl_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id,email,vpcl_id,role,link_state,email_approved)
  values (new.id,new.email,
          'VPCL-'||upper(substr(md5(new.id::text||new.email),1,6)),
          'Player','Pending approval',false)
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_vpcl on auth.users;
create trigger on_auth_user_created_vpcl
  after insert on auth.users
  for each row execute function public.handle_new_vpcl_user();
insert into public.profiles (id,email,vpcl_id,role,link_state,email_approved)
select u.id,u.email,'VPCL-'||upper(substr(md5(u.id::text||u.email),1,6)),
       'Player','Pending approval',false
from auth.users u
where not exists (select 1 from public.profiles p where p.id=u.id)
on conflict do nothing;

-- Replace all profile policies with the staff model (no stale permissive ones).
do $$
declare pol record;
begin
  for pol in select policyname from pg_policies
             where schemaname='public' and tablename='profiles'
  loop
    execute format('drop policy if exists %I on public.profiles', pol.policyname);
  end loop;
end $$;
alter table public.profiles enable row level security;
create policy profiles_select_own_or_staff on public.profiles for select
  using (auth.uid()=id or public.is_staff());
create policy profiles_insert_own_pending on public.profiles for insert
  with check (auth.uid()=id and role='Player' and link_state='Pending approval' and email_approved=false);
create policy profiles_update_own_or_staff on public.profiles for update
  using (auth.uid()=id or public.is_staff())
  with check (auth.uid()=id or public.is_staff());
create policy profiles_delete_admin_only on public.profiles for delete
  using (public.is_admin() and auth.uid()<>id);
revoke all on table public.profiles from anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.profiles to service_role;

-- Field-level protection.
create or replace function public.protect_profile_privileges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role='admin' and old.role<>'admin' and lower(new.email)<>'aquatv64@gmail.com' then
    raise exception 'Didac is the only admin';
  end if;
  if auth.uid() is null
     or coalesce(current_setting('vpcl.claiming_bot',true),'')='1' then
    if new.email_approved and not old.email_approved then
      new.email_approved_at := coalesce(new.email_approved_at, now());
    end if;
    return new;
  end if;
  if public.is_admin() then
    if auth.uid()=old.id and new.role<>'admin' then
      raise exception 'The only admin cannot remove their own admin role';
    end if;
    if new.email_approved and not old.email_approved then
      new.email_approved_at := coalesce(new.email_approved_at, now());
    elsif not new.email_approved then
      new.email_approved_at := null;
    end if;
    return new;
  end if;
  if public.is_mod() then
    if old.role='admin' then
      raise exception 'Mods cannot edit the only admin';
    end if;
    if new.role is distinct from old.role
       or new.vpcl_id is distinct from old.vpcl_id
       or new.email is distinct from old.email
       or new.bot_id is distinct from old.bot_id
       or new.player_bot_id is distinct from old.player_bot_id
       or new.identity_type is distinct from old.identity_type then
      raise exception 'Mods cannot change roles, VPCL ID, email or bot assignments';
    end if;
    if new.email_approved and not old.email_approved then
      new.email_approved_at := coalesce(new.email_approved_at, now());
    elsif not new.email_approved then
      new.email_approved_at := null;
    end if;
    return new;
  end if;
  -- Player / Manager: own ordinary data only.
  if auth.uid()<>old.id then
    raise exception 'You can only edit your own profile';
  end if;
  if new.role is distinct from old.role
     or new.link_state is distinct from old.link_state
     or new.email_approved is distinct from old.email_approved
     or new.vpcl_id is distinct from old.vpcl_id
     or new.bot_id is distinct from old.bot_id
     or new.player_bot_id is distinct from old.player_bot_id
     or new.identity_type is distinct from old.identity_type
     or new.platform_state is distinct from old.platform_state
     or new.email is distinct from old.email then
    raise exception 'Only staff can change role, approval, VPCL ID, bot account or verification';
  end if;
  if new.ea_id is distinct from old.ea_id or new.club is distinct from old.club then
    new.link_state := 'Pending approval';
    new.email_approved := false;
    new.email_approved_at := null;
  end if;
  if new.platform is distinct from old.platform
     or new.platform_id is distinct from old.platform_id then
    new.platform_state := 'Pending verification';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_privileges on public.profiles;
create trigger protect_profile_privileges
  before update on public.profiles
  for each row execute function public.protect_profile_privileges();

-- Placeholders: public/staff read; ONLY admin writes/deletes.
do $$
declare pol record;
begin
  for pol in select policyname, tablename from pg_policies
             where schemaname='public' and tablename in ('player_placeholders','club_placeholders')
  loop
    execute format('drop policy if exists %I on public.%I', pol.policyname, pol.tablename);
  end loop;
end $$;
alter table public.player_placeholders enable row level security;
alter table public.club_placeholders enable row level security;
create policy player_placeholders_read on public.player_placeholders for select using (true);
create policy player_placeholders_admin_write on public.player_placeholders
  for all using (public.is_admin()) with check (public.is_admin());
create policy club_placeholders_read on public.club_placeholders for select using (true);
create policy club_placeholders_admin_write on public.club_placeholders
  for all using (public.is_admin()) with check (public.is_admin());
revoke all on table public.player_placeholders, public.club_placeholders from anon, authenticated;
grant select on table public.player_placeholders, public.club_placeholders to anon;
grant select, insert, update, delete on table public.player_placeholders, public.club_placeholders to authenticated;
grant select, insert, update, delete on table public.player_placeholders, public.club_placeholders to service_role;

-- Verification (read-only):
-- select email,role,link_state,email_approved from public.profiles order by created_at;
-- select count(*) as admins from public.profiles where role='admin'; -- must be 1
-- select policyname,cmd from pg_policies where schemaname='public'
--   and tablename in ('profiles','player_placeholders','club_placeholders') order by tablename,policyname;


-- Private-data hardening 2026-12-21: see private-data-2026-12-21.sql (run after this file).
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
