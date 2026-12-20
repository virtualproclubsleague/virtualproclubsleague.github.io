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
