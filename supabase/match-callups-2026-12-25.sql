-- VPCL match call-ups with player acceptance (Didac, 2026-12-25).
-- The manager sends a contract to each player for each VPCL match
-- (starters by position + substitutes), including pre-created player
-- bots, so no team can field an improper lineup unnoticed. The player
-- accepts or rejects in their profile. A contract sent to an unclaimed
-- bot stays 'unclaimed' and is inherited by the real player when they
-- claim that bot. Call-ups lock 30 minutes before kickoff for the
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
  bot_id text references public.player_placeholders(bot_id) on delete set null,
  position text not null,
  squad_role text not null default 'starter'
    check (squad_role in ('starter','substitute')),
  slot int check (slot is null or (slot >= 0 and slot <= 30)),
  status text not null default 'pending'
    check (status in ('pending','accepted','rejected','unclaimed','cancelled')),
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
create index if not exists vpcl_contracts_bot_idx
  on public.vpcl_callup_contracts(bot_id);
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

-- Squad a manager may contract: real profiles of the club merged with
-- pre-created bots. Profiles RLS hides other people's rows, so this
-- security-definer function returns only squad fields (no email or
-- contacts) and only to that club's approved manager or the admin.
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
  with real_players as (
    select pr.ea_id, pr.vpcl_id, pr.positions, pr.id as profile_id,
           pr.player_bot_id as bot_id, true as claimed,
           pr.role as member_role, pr.link_state
    from public.profiles pr
    where pr.club = p_club and pr.ea_id is not null
  ),
  bots as (
    select ph.ea_id, ph.vpcl_id, ph.positions,
           ph.claimed_by as profile_id, ph.bot_id,
           (ph.claimed_by is not null) as claimed,
           null::text as member_role, null::text as link_state
    from public.player_placeholders ph
    where ph.club = p_club
      and not exists (select 1 from real_players rp
                      where lower(btrim(rp.ea_id)) = ph.ea_id_norm)
  )
  select * from real_players
  union all
  select * from bots
  order by 1;
end;
$$;
revoke all on function public.vpcl_squad_for_manager(text) from public, anon;
grant execute on function public.vpcl_squad_for_manager(text) to authenticated;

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

-- Contract guard: fixture/club come from the call-up; a manager may
-- only contract players of his own squad (real profile of the club or
-- a bot of the club) and may never mark a contract accepted/rejected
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
    new.bot_id := old.bot_id;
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
    if new.bot_id is not null and not exists (
      select 1 from public.player_placeholders ph
      where ph.bot_id = new.bot_id and ph.club = cu.club
        and ph.ea_id_norm = lower(btrim(new.ea_id))) then
      raise exception 'That player bot is not in this club squad';
    end if;
    if new.profile_id is null and new.bot_id is null then
      raise exception 'A contract needs a squad player or a player bot';
    end if;
    -- Unclaimed bot contracts wait for the real player; contracts to a
    -- real profile wait for their answer.
    if new.profile_id is null and new.status = 'pending' then
      new.status := 'unclaimed';
    end if;
    if new.profile_id is not null and new.status = 'unclaimed' then
      new.status := 'pending';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists vpcl_contract_guard on public.vpcl_callup_contracts;
create trigger vpcl_contract_guard
  before insert or update on public.vpcl_callup_contracts
  for each row execute function public.vpcl_contract_guard();

-- When a bot is claimed, its live contracts pass to the real player,
-- who then accepts or rejects them like any other contract.
create or replace function public.vpcl_contracts_follow_bot_claim()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.claimed_by is not null
     and (old.claimed_by is null or old.claimed_by <> new.claimed_by) then
    update public.vpcl_callup_contracts c
    set profile_id = new.claimed_by,
        vpcl_id = coalesce((select pr.vpcl_id from public.profiles pr
                            where pr.id = new.claimed_by), c.vpcl_id),
        status = case when c.status = 'unclaimed' then 'pending' else c.status end,
        updated_at = now()
    where c.bot_id = new.bot_id and c.status in ('unclaimed','pending');
  end if;
  return new;
end;
$$;
drop trigger if exists vpcl_contracts_follow_bot_claim on public.player_placeholders;
create trigger vpcl_contracts_follow_bot_claim
  after update of claimed_by on public.player_placeholders
  for each row execute function public.vpcl_contracts_follow_bot_claim();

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
  'One contract per player per match (starter/substitute, position); player accepts/rejects; unclaimed = bot not claimed yet.';

notify pgrst, 'reload schema';
