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
