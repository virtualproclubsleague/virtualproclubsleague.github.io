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
