-- VPCL match call-ups with player acceptance (Didac, 2026-12-25).
-- The manager sends a contract to each player for each VPCL match
-- (starters by position + substitutes) so no team can field an
-- improper lineup unnoticed. The player accepts or rejects in their
-- profile. CORRECTION (Didac, same day): player bots exist ONLY for
-- the historical Season II-VI squads. In Season VII no new bots are
-- created or offered: every EA ID registers independently with a real
-- account, and a match contract can ONLY go to a registered real
-- player of the club, never to a bot. If a registering EA ID matches
-- a historical bot, the existing claim flow replaces that bot with
-- the real person (inherits VPCL ID/club/stats, bot disappears, no
-- duplicates) and from then on they receive contracts as registered.
-- The club manager always has 999 match contracts: a fixed,
-- non-consumable balance that never goes down when contracts are
-- sent, so sending is never blocked by balance. Only the admin
-- (Didac) grants/removes the Manager role and assigns the club;
-- nobody becomes manager by registering and a manager cannot name
-- another manager (enforced by protect_profile_privileges + RLS).
-- Call-ups lock 30 minutes before kickoff for the
-- manager; the admin (Didac, only admin) can correct at any time.
-- Nothing here sanctions anyone automatically: the admin panel only
-- flags a possible improper lineup for Didac to review under the rules.
-- Run once in Supabase SQL Editor (project vpcl). Idempotent.
-- Depends on: profiles, player_placeholders, vpcl_fixtures, is_admin().

create table if not exists public.vpcl_callups (
  id uuid primary key default gen_random_uuid(),
  fixture_id uuid not null references public.vpcl_fixtures(id) on delete cascade,
  club text not null,
  formation text not null default '4-3-3'
    check (formation in ('4-3-3','4-2-3-1','3-5-2','4-4-2')),
  status text not null default 'sent'
    check (status in ('draft','sent','closed','cancelled')),
  closes_at timestamptz,
  sent_by uuid references auth.users(id) on delete set null,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (fixture_id, club)
);
create index if not exists vpcl_callups_fixture_idx
  on public.vpcl_callups(fixture_id);
create index if not exists vpcl_callups_club_idx
  on public.vpcl_callups(club);

create table if not exists public.vpcl_callup_contracts (
  id uuid primary key default gen_random_uuid(),
  callup_id uuid not null references public.vpcl_callups(id) on delete cascade,
  fixture_id uuid not null references public.vpcl_fixtures(id) on delete cascade,
  club text not null,
  ea_id text not null,
  ea_id_norm text generated always as (lower(btrim(ea_id))) stored,
  vpcl_id text,
  profile_id uuid references public.profiles(id) on delete set null,
  position text not null,
  squad_role text not null default 'starter'
    check (squad_role in ('starter','substitute')),
  slot int check (slot is null or (slot >= 0 and slot <= 30)),
  status text not null default 'pending'
    check (status in ('pending','accepted','rejected','cancelled')),
  sent_at timestamptz not null default now(),
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists vpcl_contracts_callup_idx
  on public.vpcl_callup_contracts(callup_id);
create index if not exists vpcl_contracts_fixture_idx
  on public.vpcl_callup_contracts(fixture_id);
create index if not exists vpcl_contracts_profile_idx
  on public.vpcl_callup_contracts(profile_id);
-- One live contract per player per match, across both clubs: a player
-- cannot be contracted by two clubs (or twice) for the same fixture.
create unique index if not exists vpcl_contracts_one_per_player_fixture
  on public.vpcl_callup_contracts(fixture_id, ea_id_norm)
  where status <> 'cancelled';
-- One live contract per slot in a call-up.
create unique index if not exists vpcl_contracts_one_per_slot
  on public.vpcl_callup_contracts(callup_id, slot)
  where status <> 'cancelled' and slot is not null;

-- Approved manager of a club (admin counts as manager everywhere).
create or replace function public.is_approved_manager(p_club text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'Manager' and club = p_club
      and link_state = 'Approved');
$$;
revoke all on function public.is_approved_manager(text) from public, anon;
grant execute on function public.is_approved_manager(text) to authenticated;

-- Squad a manager may contract in Season VII: registered real
-- profiles of the club ONLY. Historical Season II-VI bots are never
-- returned here, so they cannot be offered or contracted. Profiles
-- RLS hides other people's rows, so this security-definer function
-- returns only squad fields (no email or contacts) and only to that
-- club's approved manager or the admin.
create or replace function public.vpcl_squad_for_manager(p_club text)
returns table (ea_id text, vpcl_id text, positions text[],
               profile_id uuid, bot_id text, claimed boolean,
               member_role text, link_state text)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_approved_manager(p_club) then
    raise exception 'Only the approved manager of this club (or the admin) can see its squad contracts';
  end if;
  return query
  select pr.ea_id, pr.vpcl_id, pr.positions, pr.id as profile_id,
         pr.player_bot_id as bot_id, true as claimed,
         pr.role as member_role, pr.link_state
  from public.profiles pr
  where pr.club = p_club and pr.ea_id is not null
  order by pr.ea_id;
end;
$$;
revoke all on function public.vpcl_squad_for_manager(text) from public, anon;
grant execute on function public.vpcl_squad_for_manager(text) to authenticated;

-- Fixed, non-consumable manager contract balance: always 999, it
-- never goes down when contracts are sent and never blocks sending.
create or replace function public.vpcl_manager_contract_balance()
returns int language sql immutable as $$ select 999 $$;
revoke all on function public.vpcl_manager_contract_balance() from public, anon;
grant execute on function public.vpcl_manager_contract_balance() to authenticated;

-- Call-up guard: club must play the fixture; closing time is kickoff
-- minus 30 minutes and only the admin may move it.
create or replace function public.vpcl_callup_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare fx public.vpcl_fixtures;
begin
  select * into fx from public.vpcl_fixtures where id = new.fixture_id;
  if not found then raise exception 'Fixture not found'; end if;
  if new.club <> fx.home_club and new.club <> fx.away_club then
    raise exception 'This club does not play this fixture';
  end if;
  if tg_op = 'INSERT' then
    if new.closes_at is null or not public.is_admin() then
      new.closes_at := fx.scheduled_at - interval '30 minutes';
    end if;
    if new.sent_by is null then new.sent_by := auth.uid(); end if;
    if new.status = 'sent' and new.sent_at is null then new.sent_at := now(); end if;
  else
    if not public.is_admin() then
      new.closes_at := old.closes_at;
      new.fixture_id := old.fixture_id;
      new.club := old.club;
    end if;
    if new.status = 'sent' and old.status <> 'sent' and new.sent_at is null then
      new.sent_at := now();
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists vpcl_callup_guard on public.vpcl_callups;
create trigger vpcl_callup_guard
  before insert or update on public.vpcl_callups
  for each row execute function public.vpcl_callup_guard();

-- Contract guard: fixture/club come from the call-up; a contract can
-- only go to a registered real player of the club (Season VII: never
-- to a historical bot), a manager may only contract his own squad
-- and may never mark a contract accepted/rejected
-- for the player; a player may only answer their own pending contract
-- and change nothing else. The admin may correct anything.
create or replace function public.vpcl_contract_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare cu public.vpcl_callups;
begin
  select * into cu from public.vpcl_callups where id = new.callup_id;
  if not found then raise exception 'Call-up not found'; end if;
  new.fixture_id := cu.fixture_id;
  new.club := cu.club;
  new.updated_at := now();

  if new.status <> 'cancelled' and new.profile_id is null then
    raise exception 'Season VII contracts only go to registered real players, never to player bots';
  end if;

  if public.is_admin() then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.profile_id = auth.uid()
     and new.status in ('accepted','rejected')
     and new.status is distinct from old.status then
    -- Player answering their own contract: status + responded_at only.
    if old.status <> 'pending' then
      raise exception 'This contract was already answered';
    end if;
    if new.status not in ('accepted','rejected') then
      raise exception 'A player can only accept or reject their contract';
    end if;
    new.callup_id := old.callup_id;
    new.ea_id := old.ea_id;
    new.vpcl_id := old.vpcl_id;
    new.profile_id := old.profile_id;
    new.position := old.position;
    new.squad_role := old.squad_role;
    new.slot := old.slot;
    new.sent_at := old.sent_at;
    new.responded_at := now();
    return new;
  end if;

  -- Manager path (insert, change, cancel) before the closing time.
  if not public.is_approved_manager(cu.club) then
    raise exception 'Only the approved manager of this club can send contracts';
  end if;
  if now() >= cu.closes_at then
    raise exception 'Call-up closed 30 minutes before kickoff; only the admin can change it now';
  end if;
  if new.status in ('accepted','rejected') and
     (tg_op = 'INSERT' or new.status is distinct from old.status) then
    raise exception 'Only the player can accept or reject their contract';
  end if;
  if new.status <> 'cancelled' then
    if new.profile_id is not null and not exists (
      select 1 from public.profiles pr
      where pr.id = new.profile_id and pr.club = cu.club
        and lower(btrim(pr.ea_id)) = lower(btrim(new.ea_id))) then
      raise exception 'That player profile is not in this club squad';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists vpcl_contract_guard on public.vpcl_callup_contracts;
create trigger vpcl_contract_guard
  before insert or update on public.vpcl_callup_contracts
  for each row execute function public.vpcl_contract_guard();


alter table public.vpcl_callups enable row level security;
alter table public.vpcl_callup_contracts enable row level security;

drop policy if exists "callups read own" on public.vpcl_callups;
create policy "callups read own" on public.vpcl_callups for select
  using (public.is_admin()
         or public.is_approved_manager(club)
         or exists (select 1 from public.vpcl_callup_contracts c
                    where c.callup_id = id and c.profile_id = auth.uid()));

drop policy if exists "callups manager write" on public.vpcl_callups;
create policy "callups manager write" on public.vpcl_callups for insert
  with check (public.is_admin()
              or (public.is_approved_manager(club) and now() < closes_at));
drop policy if exists "callups manager update" on public.vpcl_callups;
create policy "callups manager update" on public.vpcl_callups for update
  using (public.is_admin()
         or (public.is_approved_manager(club) and now() < closes_at))
  with check (public.is_admin() or public.is_approved_manager(club));
drop policy if exists "callups manager delete" on public.vpcl_callups;
create policy "callups manager delete" on public.vpcl_callups for delete
  using (public.is_admin()
         or (public.is_approved_manager(club) and now() < closes_at));

drop policy if exists "contracts read own" on public.vpcl_callup_contracts;
create policy "contracts read own" on public.vpcl_callup_contracts for select
  using (public.is_admin()
         or profile_id = auth.uid()
         or public.is_approved_manager(club));
drop policy if exists "contracts manager insert" on public.vpcl_callup_contracts;
create policy "contracts manager insert" on public.vpcl_callup_contracts for insert
  with check (public.is_admin() or public.is_approved_manager(club));
drop policy if exists "contracts update own or manager" on public.vpcl_callup_contracts;
create policy "contracts update own or manager" on public.vpcl_callup_contracts for update
  using (public.is_admin()
         or profile_id = auth.uid()
         or public.is_approved_manager(club))
  with check (public.is_admin()
              or profile_id = auth.uid()
              or public.is_approved_manager(club));
drop policy if exists "contracts manager delete" on public.vpcl_callup_contracts;
create policy "contracts manager delete" on public.vpcl_callup_contracts for delete
  using (public.is_admin()
         or (public.is_approved_manager(club)
             and exists (select 1 from public.vpcl_callups cu
                         where cu.id = callup_id and now() < cu.closes_at)));

revoke all on public.vpcl_callups from anon, authenticated;
revoke all on public.vpcl_callup_contracts from anon, authenticated;
grant select, insert, update, delete on public.vpcl_callups to authenticated;
grant select, insert, update, delete on public.vpcl_callup_contracts to authenticated;
grant select, insert, update, delete on public.vpcl_callups to service_role;
grant select, insert, update, delete on public.vpcl_callup_contracts to service_role;

comment on table public.vpcl_callups is
  'Per-match call-up sent by a club manager; locks 30 min before kickoff for the manager, admin can always correct.';
comment on table public.vpcl_callup_contracts is
  'One contract per registered real player per match (starter/substitute, position); player accepts/rejects. Never to a bot: bots are Season II-VI history only.';

notify pgrst, 'reload schema';
