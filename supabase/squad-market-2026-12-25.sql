-- VPCL Season VII squad management with a CLOSED market (Didac,
-- 2026-12-25): "Mercado cerrado: solo fichar/dar de baja cuando tu
-- lo abras". Squads are 12-25 registered real players; historical
-- Season II-VI bots never count and are never signable. The market
-- is closed by default and only the admin (Didac) opens/closes it,
-- optionally with opening/closing dates. While closed, a manager
-- cannot sign or release anyone: the UI explains it and the server
-- rejects it even if the page is manipulated. Signing: a manager
-- offers to a registered free player (no club, or freed by an
-- authorised release); the player accepts/rejects in their profile
-- before joining the squad; nobody signs a player who still has a
-- club. Release: the manager requests it, it stays pending until
-- the admin authorises it; only then is the player free, their
-- future pending/accepted match contracts are cancelled and they
-- may sign elsewhere. The system flags sanctions/unauthorised moves
-- for the admin and never sanctions anyone by itself.
-- NOTE: normativa v2.1 point 2.3 still says "open market" in the
-- PDF; this closed market is Didac's current Season VII criterion
-- on the website and does not rewrite the PDF.
-- Run once in Supabase SQL Editor (project vpcl). Idempotent.
-- Depends on: profiles, vpcl_callup_contracts, vpcl_fixtures,
-- is_admin(), is_approved_manager() (match-callups SQL).

-- Optional sanction marker the admin can set on a profile. It only
-- produces a warning on market moves; it never blocks or sanctions
-- by itself.
alter table public.profiles
  add column if not exists sanction_until timestamptz;
alter table public.profiles
  add column if not exists sanction_note text;

create table if not exists public.vpcl_market_state (
  id int primary key check (id = 1),
  is_open boolean not null default false,
  opens_at timestamptz,
  closes_at timestamptz,
  note text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (opens_at is null or closes_at is null or closes_at > opens_at)
);
insert into public.vpcl_market_state (id, is_open)
values (1, false)
on conflict (id) do nothing;

create table if not exists public.vpcl_signing_offers (
  id uuid primary key default gen_random_uuid(),
  club text not null check (length(trim(club)) > 0),
  player_id uuid not null references public.profiles(id) on delete cascade,
  ea_id text not null,
  status text not null default 'pending'
    check (status in ('pending','accepted','rejected','cancelled','expired')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  sanction_warning boolean not null default false
);
create unique index if not exists vpcl_offers_one_pending_per_player
  on public.vpcl_signing_offers(player_id) where status = 'pending';
create index if not exists vpcl_offers_club_idx
  on public.vpcl_signing_offers(club, status);

create table if not exists public.vpcl_release_requests (
  id uuid primary key default gen_random_uuid(),
  club text not null check (length(trim(club)) > 0),
  player_id uuid not null references public.profiles(id) on delete cascade,
  ea_id text not null,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','cancelled')),
  requested_by uuid references auth.users(id) on delete set null,
  requested_at timestamptz not null default now(),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  cancelled_contracts int not null default 0,
  sanction_warning boolean not null default false
);
create unique index if not exists vpcl_releases_one_pending_per_player
  on public.vpcl_release_requests(player_id) where status = 'pending';
create index if not exists vpcl_releases_club_idx
  on public.vpcl_release_requests(club, status);

create table if not exists public.vpcl_squad_movements (
  id uuid primary key default gen_random_uuid(),
  movement_type text not null
    check (movement_type in ('signing_offer','signing_accepted',
      'signing_rejected','signing_cancelled','release_requested',
      'release_approved','release_rejected','release_cancelled',
      'admin_correction','market_opened','market_closed')),
  club text,
  player_id uuid references public.profiles(id) on delete set null,
  ea_id text,
  from_club text,
  to_club text,
  actor_id uuid references auth.users(id) on delete set null,
  actor_role text,
  details text,
  sanction_warning boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists vpcl_movements_club_idx
  on public.vpcl_squad_movements(club, created_at desc);
create index if not exists vpcl_movements_player_idx
  on public.vpcl_squad_movements(player_id, created_at desc);

-- Effective market state: the admin switch plus optional dates.
create or replace function public.vpcl_market_is_open()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select is_open
      and (opens_at is null or now() >= opens_at)
      and (closes_at is null or now() < closes_at)
    from public.vpcl_market_state where id = 1), false);
$$;
revoke all on function public.vpcl_market_is_open() from public, anon;
grant execute on function public.vpcl_market_is_open() to authenticated;

-- Registered real squad size. Bots are placeholders, not profiles,
-- so they can never count here. Admin/Mod accounts do not count.
create or replace function public.vpcl_squad_count(p_club text)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.profiles
  where club = p_club and ea_id is not null
    and role in ('Player','Manager');
$$;
revoke all on function public.vpcl_squad_count(text) from public, anon;
grant execute on function public.vpcl_squad_count(text) to authenticated;

create or replace function public.vpcl_market_log(
  p_type text, p_club text, p_player uuid, p_ea_id text,
  p_from text, p_to text, p_details text, p_sanction boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v_role text;
begin
  select role into v_role from public.profiles where id = auth.uid();
  insert into public.vpcl_squad_movements
    (movement_type, club, player_id, ea_id, from_club, to_club,
     actor_id, actor_role, details, sanction_warning)
  values (p_type, p_club, p_player, p_ea_id, p_from, p_to,
     auth.uid(), v_role, p_details, coalesce(p_sanction, false));
end;
$$;
revoke all on function public.vpcl_market_log(text,text,uuid,text,text,text,text,boolean)
  from public, anon, authenticated;

-- Profile guard additions, on top of the current
-- protect_profile_privileges: direct club changes outside the
-- market RPCs (vpcl.market_move) or the historical-bot claim flow
-- are rejected for everyone except the admin, so the closed market
-- cannot be bypassed by editing a profile; sanction fields are
-- admin-only; and no club may ever exceed 25 registered players.
create or replace function public.protect_profile_privileges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role='admin' and old.role<>'admin' and lower(new.email)<>'aquatv64@gmail.com' then
    raise exception 'Didac is the only admin';
  end if;
  if auth.uid() is null
     or coalesce(current_setting('vpcl.claiming_bot',true),'')='1'
     or coalesce(current_setting('vpcl.market_move',true),'')='1' then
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
  -- Non-admin: sanction marker and club are not theirs to change.
  if new.sanction_until is distinct from old.sanction_until
     or new.sanction_note is distinct from old.sanction_note then
    raise exception 'Only the admin can change a sanction marker';
  end if;
  if new.club is distinct from old.club then
    raise exception 'Club changes only happen through the VPCL market when the admin opens it';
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
  if new.ea_id is distinct from old.ea_id then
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

-- Hard squad cap on every route into a club (registration, bot
-- claim, market signing, admin correction): maximum 25.
create or replace function public.vpcl_squad_cap_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.club is not null and new.ea_id is not null
     and new.role in ('Player','Manager')
     and (tg_op = 'INSERT' or old.club is distinct from new.club
          or old.role not in ('Player','Manager')) then
    perform pg_advisory_xact_lock(hashtext('vpcl-squad-' || new.club));
    if (select count(*) from public.profiles
        where club = new.club and ea_id is not null
          and role in ('Player','Manager') and id <> new.id) >= 25 then
      raise exception 'Squad full: maximum 25 registered players in %', new.club;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists vpcl_squad_cap_guard on public.profiles;
create trigger vpcl_squad_cap_guard
  before insert or update of club, role, ea_id on public.profiles
  for each row execute function public.vpcl_squad_cap_guard();

-- Market status for any signed-in user (managers must see whether
-- the admin has opened it, with dates). No private data.
create or replace function public.vpcl_market_status()
returns table (is_open boolean, effective_open boolean,
               opens_at timestamptz, closes_at timestamptz,
               note text, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  return query
  select s.is_open, public.vpcl_market_is_open(),
         s.opens_at, s.closes_at, s.note, s.updated_at
  from public.vpcl_market_state s where s.id = 1;
end;
$$;
revoke all on function public.vpcl_market_status() from public, anon;
grant execute on function public.vpcl_market_status() to authenticated;

-- Admin opens/closes the market, with optional dates.
create or replace function public.vpcl_market_set(
  p_open boolean, p_opens_at timestamptz default null,
  p_closes_at timestamptz default null, p_note text default null)
returns table (is_open boolean, effective_open boolean,
               opens_at timestamptz, closes_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only the admin can open or close the market';
  end if;
  if p_opens_at is not null and p_closes_at is not null
     and p_closes_at <= p_opens_at then
    raise exception 'Closing date must be after opening date';
  end if;
  update public.vpcl_market_state
     set is_open = p_open, opens_at = p_opens_at,
         closes_at = p_closes_at, note = nullif(trim(p_note), ''),
         updated_by = auth.uid(), updated_at = now()
   where id = 1;
  perform public.vpcl_market_log(
    case when p_open then 'market_opened' else 'market_closed' end,
    null, null, null, null, null,
    case when p_open then 'Admin opened the market'
         else 'Admin closed the market' end);
  return query select s.is_open, public.vpcl_market_is_open(),
                      s.opens_at, s.closes_at
               from public.vpcl_market_state s where s.id = 1;
end;
$$;
revoke all on function public.vpcl_market_set(boolean,timestamptz,timestamptz,text)
  from public, anon;
grant execute on function public.vpcl_market_set(boolean,timestamptz,timestamptz,text)
  to authenticated;

-- Own squad for the manager/admin, EA ID in letters only: the
-- private VPCL ID is never returned here.
create or replace function public.vpcl_market_squad(p_club text)
returns table (profile_id uuid, ea_id text, positions text[],
               member_role text, link_state text,
               sanction_warning boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_approved_manager(p_club) then
    raise exception 'Only the approved manager of this club (or the admin) can see its squad';
  end if;
  return query
  select pr.id, pr.ea_id, pr.positions, pr.role, pr.link_state,
         (pr.sanction_until is not null and pr.sanction_until > now())
  from public.profiles pr
  where pr.club = p_club and pr.ea_id is not null
    and pr.role in ('Player','Manager')
  order by pr.ea_id;
end;
$$;
revoke all on function public.vpcl_market_squad(text) from public, anon;
grant execute on function public.vpcl_market_squad(text) to authenticated;

-- Free registered players a manager may offer to: no club, approved
-- link, real profile only (bots are placeholders and never appear).
create or replace function public.vpcl_free_players(p_query text default '')
returns table (profile_id uuid, ea_id text, positions text[],
               sanction_warning boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_club text;
begin
  select club into v_club from public.profiles
  where id = auth.uid() and role = 'Manager' and link_state = 'Approved';
  if not public.is_admin() and v_club is null then
    raise exception 'Only an approved manager (or the admin) can search free players';
  end if;
  return query
  select pr.id, pr.ea_id, pr.positions,
         (pr.sanction_until is not null and pr.sanction_until > now())
  from public.profiles pr
  where pr.club is null and pr.ea_id is not null
    and pr.role = 'Player' and pr.link_state = 'Approved'
    and (coalesce(trim(p_query),'') = ''
         or pr.ea_id ilike '%' || trim(p_query) || '%')
  order by pr.ea_id
  limit 40;
end;
$$;
revoke all on function public.vpcl_free_players(text) from public, anon;
grant execute on function public.vpcl_free_players(text) to authenticated;

-- Manager sends a signing offer. Closed market, full squad and
-- player-with-club are all rejected here, on the server.
create or replace function public.vpcl_offer_signing(
  p_club text, p_player uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare pr public.profiles; v_id uuid; v_warn boolean;
begin
  if not public.is_approved_manager(p_club) then
    raise exception 'Only the approved manager of this club can sign players';
  end if;
  if not public.is_admin() and not public.vpcl_market_is_open() then
    raise exception 'Market closed: signings only happen when the admin opens the market';
  end if;
  perform pg_advisory_xact_lock(hashtext('vpcl-squad-' || p_club));
  if public.vpcl_squad_count(p_club) >= 25 then
    raise exception 'Squad full: maximum 25 registered players';
  end if;
  select * into pr from public.profiles where id = p_player for update;
  if not found or pr.ea_id is null or pr.role <> 'Player'
     or pr.link_state <> 'Approved' then
    raise exception 'That player is not a registered approved player';
  end if;
  if pr.club is not null then
    raise exception 'That player already has a club; an authorised release must come first';
  end if;
  v_warn := pr.sanction_until is not null and pr.sanction_until > now();
  insert into public.vpcl_signing_offers
    (club, player_id, ea_id, created_by, sanction_warning)
  values (p_club, pr.id, pr.ea_id, auth.uid(), v_warn)
  returning id into v_id;
  perform public.vpcl_market_log('signing_offer', p_club, pr.id,
    pr.ea_id, null, p_club, 'Signing offer sent', v_warn);
  return v_id;
exception when unique_violation then
  raise exception 'That player already has a pending signing offer';
end;
$$;
revoke all on function public.vpcl_offer_signing(text,uuid) from public, anon;
grant execute on function public.vpcl_offer_signing(text,uuid) to authenticated;

-- Player accepts/rejects their own offer. Accepting joins the
-- squad only if the market is still open (admin may override),
-- the player is still free and the squad is below 25.
create or replace function public.vpcl_respond_signing(
  p_offer uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = public as $$
declare o public.vpcl_signing_offers; pr public.profiles;
begin
  select * into o from public.vpcl_signing_offers
  where id = p_offer for update;
  if not found then raise exception 'Offer not found'; end if;
  if o.player_id <> auth.uid() and not public.is_admin() then
    raise exception 'Only the player can answer their signing offer';
  end if;
  if o.status <> 'pending' then
    raise exception 'This offer was already answered';
  end if;
  if not p_accept then
    update public.vpcl_signing_offers
       set status = 'rejected', responded_at = now(),
           decided_by = auth.uid() where id = o.id;
    perform public.vpcl_market_log('signing_rejected', o.club,
      o.player_id, o.ea_id, null, o.club, 'Player rejected the offer',
      o.sanction_warning);
    return 'rejected';
  end if;
  if not public.is_admin() and not public.vpcl_market_is_open() then
    raise exception 'Market closed: this signing can only be completed when the admin opens the market';
  end if;
  perform pg_advisory_xact_lock(hashtext('vpcl-squad-' || o.club));
  select * into pr from public.profiles where id = o.player_id for update;
  if pr.club is not null then
    raise exception 'You already have a club; an authorised release must come first';
  end if;
  if public.vpcl_squad_count(o.club) >= 25 then
    raise exception 'Squad full: maximum 25 registered players';
  end if;
  perform set_config('vpcl.market_move', '1', true);
  update public.profiles
     set club = o.club, situation = 'I already have a club'
   where id = pr.id;
  update public.vpcl_signing_offers
     set status = 'accepted', responded_at = now(),
         decided_by = auth.uid() where id = o.id;
  perform public.vpcl_market_log('signing_accepted', o.club, pr.id,
    pr.ea_id, null, o.club, 'Player accepted and joined the squad',
    o.sanction_warning);
  return 'accepted';
end;
$$;
revoke all on function public.vpcl_respond_signing(uuid,boolean) from public, anon;
grant execute on function public.vpcl_respond_signing(uuid,boolean) to authenticated;

-- Manager (or admin) cancels a pending offer.
create or replace function public.vpcl_cancel_signing(p_offer uuid)
returns text language plpgsql security definer set search_path = public as $$
declare o public.vpcl_signing_offers;
begin
  select * into o from public.vpcl_signing_offers
  where id = p_offer for update;
  if not found then raise exception 'Offer not found'; end if;
  if not public.is_approved_manager(o.club) then
    raise exception 'Only the manager of that club (or the admin) can cancel this offer';
  end if;
  if o.status <> 'pending' then
    raise exception 'Only a pending offer can be cancelled';
  end if;
  update public.vpcl_signing_offers
     set status = 'cancelled', responded_at = now(),
         decided_by = auth.uid() where id = o.id;
  perform public.vpcl_market_log('signing_cancelled', o.club,
    o.player_id, o.ea_id, null, o.club, 'Signing offer cancelled',
    o.sanction_warning);
  return 'cancelled';
end;
$$;
revoke all on function public.vpcl_cancel_signing(uuid) from public, anon;
grant execute on function public.vpcl_cancel_signing(uuid) to authenticated;

-- Manager requests a release. It does NOT free the player: it
-- stays pending until the admin authorises it.
create or replace function public.vpcl_request_release(
  p_club text, p_player uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare pr public.profiles; v_id uuid; v_warn boolean;
begin
  if not public.is_approved_manager(p_club) then
    raise exception 'Only the approved manager of this club can request releases';
  end if;
  if not public.is_admin() and not public.vpcl_market_is_open() then
    raise exception 'Market closed: releases only happen when the admin opens the market';
  end if;
  select * into pr from public.profiles where id = p_player for update;
  if not found or pr.club is distinct from p_club then
    raise exception 'That player is not in this club squad';
  end if;
  v_warn := pr.sanction_until is not null and pr.sanction_until > now();
  insert into public.vpcl_release_requests
    (club, player_id, ea_id, requested_by, sanction_warning)
  values (p_club, pr.id, pr.ea_id, auth.uid(), v_warn)
  returning id into v_id;
  perform public.vpcl_market_log('release_requested', p_club, pr.id,
    pr.ea_id, p_club, null,
    'Release requested, pending admin authorisation', v_warn);
  return v_id;
exception when unique_violation then
  raise exception 'That player already has a pending release request';
end;
$$;
revoke all on function public.vpcl_request_release(text,uuid) from public, anon;
grant execute on function public.vpcl_request_release(text,uuid) to authenticated;

-- Admin authorises/rejects a release. Authorising frees the player
-- and cancels their future pending/accepted match contracts.
create or replace function public.vpcl_decide_release(
  p_release uuid, p_approve boolean, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare r public.vpcl_release_requests; pr public.profiles; v_cancelled int;
begin
  if not public.is_admin() then
    raise exception 'Only the admin can authorise a release';
  end if;
  select * into r from public.vpcl_release_requests
  where id = p_release for update;
  if not found then raise exception 'Release request not found'; end if;
  if r.status <> 'pending' then
    raise exception 'This release was already decided';
  end if;
  if not p_approve then
    update public.vpcl_release_requests
       set status = 'rejected', decided_by = auth.uid(),
           decided_at = now(), decision_note = nullif(trim(p_note),'')
     where id = r.id;
    perform public.vpcl_market_log('release_rejected', r.club,
      r.player_id, r.ea_id, r.club, null,
      'Admin rejected the release', r.sanction_warning);
    return 'rejected';
  end if;
  select * into pr from public.profiles where id = r.player_id for update;
  if pr.club is distinct from r.club then
    raise exception 'That player is no longer in this club squad';
  end if;
  update public.vpcl_callup_contracts c
     set status = 'cancelled', updated_at = now()
   where c.profile_id = pr.id and c.status in ('pending','accepted')
     and exists (select 1 from public.vpcl_fixtures f
                 where f.id = c.fixture_id and f.scheduled_at > now());
  get diagnostics v_cancelled = row_count;
  perform set_config('vpcl.market_move', '1', true);
  update public.profiles
     set club = null, situation = 'Looking for a club'
   where id = pr.id;
  update public.vpcl_release_requests
     set status = 'approved', decided_by = auth.uid(),
         decided_at = now(), decision_note = nullif(trim(p_note),''),
         cancelled_contracts = v_cancelled
   where id = r.id;
  perform public.vpcl_market_log('release_approved', r.club, pr.id,
    pr.ea_id, r.club, null,
    'Admin authorised the release; ' || v_cancelled ||
    ' future match contract(s) cancelled', r.sanction_warning);
  return 'approved';
end;
$$;
revoke all on function public.vpcl_decide_release(uuid,boolean,text)
  from public, anon;
grant execute on function public.vpcl_decide_release(uuid,boolean,text)
  to authenticated;

-- Manager cancels their own pending release request.
create or replace function public.vpcl_cancel_release(p_release uuid)
returns text language plpgsql security definer set search_path = public as $$
declare r public.vpcl_release_requests;
begin
  select * into r from public.vpcl_release_requests
  where id = p_release for update;
  if not found then raise exception 'Release request not found'; end if;
  if not public.is_approved_manager(r.club) then
    raise exception 'Only the manager of that club (or the admin) can cancel this release';
  end if;
  if r.status <> 'pending' then
    raise exception 'Only a pending release can be cancelled';
  end if;
  update public.vpcl_release_requests
     set status = 'cancelled', decided_by = auth.uid(), decided_at = now()
   where id = r.id;
  perform public.vpcl_market_log('release_cancelled', r.club,
    r.player_id, r.ea_id, r.club, null, 'Release request cancelled',
    r.sanction_warning);
  return 'cancelled';
end;
$$;
revoke all on function public.vpcl_cancel_release(uuid) from public, anon;
grant execute on function public.vpcl_cancel_release(uuid) to authenticated;

-- Admin manual correction at any time, market open or closed:
-- move a registered player to a club or set them free, always
-- respecting the 25 cap and leaving a history record. Leaving a
-- club cancels future pending/accepted match contracts.
create or replace function public.vpcl_admin_move_player(
  p_ea_id text, p_to_club text default null, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare pr public.profiles; v_cancelled int := 0; v_warn boolean;
  v_to text := nullif(trim(coalesce(p_to_club,'')), '');
begin
  if not public.is_admin() then
    raise exception 'Only the admin can correct squad moves';
  end if;
  select * into pr from public.profiles
  where lower(btrim(ea_id)) = lower(btrim(p_ea_id))
  order by created_at limit 1 for update;
  if not found then
    raise exception 'No registered player with that EA ID';
  end if;
  if v_to is not null and v_to is distinct from pr.club then
    perform pg_advisory_xact_lock(hashtext('vpcl-squad-' || v_to));
    if public.vpcl_squad_count(v_to) >= 25 then
      raise exception 'Squad full: maximum 25 registered players in %', v_to;
    end if;
  end if;
  v_warn := pr.sanction_until is not null and pr.sanction_until > now();
  if pr.club is not null and v_to is distinct from pr.club then
    update public.vpcl_callup_contracts c
       set status = 'cancelled', updated_at = now()
     where c.profile_id = pr.id and c.status in ('pending','accepted')
       and exists (select 1 from public.vpcl_fixtures f
                   where f.id = c.fixture_id and f.scheduled_at > now());
    get diagnostics v_cancelled = row_count;
    update public.vpcl_release_requests
       set status = 'cancelled', decided_by = auth.uid(), decided_at = now()
     where player_id = pr.id and status = 'pending';
  end if;
  perform set_config('vpcl.market_move', '1', true);
  update public.profiles
     set club = v_to,
         situation = case when v_to is null then 'Looking for a club'
                          else 'I already have a club' end
   where id = pr.id;
  perform public.vpcl_market_log('admin_correction', coalesce(v_to, pr.club),
    pr.id, pr.ea_id, pr.club, v_to,
    coalesce(nullif(trim(p_note),''), 'Admin correction') ||
    '; ' || v_cancelled || ' future contract(s) cancelled', v_warn);
  return coalesce(v_to, 'free');
end;
$$;
revoke all on function public.vpcl_admin_move_player(text,text,text)
  from public, anon;
grant execute on function public.vpcl_admin_move_player(text,text,text)
  to authenticated;

-- Admin sets/clears the sanction warning marker by EA ID.
create or replace function public.vpcl_admin_set_sanction(
  p_ea_id text, p_until timestamptz default null, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare pr public.profiles;
begin
  if not public.is_admin() then
    raise exception 'Only the admin can set a sanction marker';
  end if;
  select * into pr from public.profiles
  where lower(btrim(ea_id)) = lower(btrim(p_ea_id))
  order by created_at limit 1 for update;
  if not found then raise exception 'No registered player with that EA ID'; end if;
  update public.profiles
     set sanction_until = p_until, sanction_note = nullif(trim(p_note),'')
   where id = pr.id;
  return pr.ea_id;
end;
$$;
revoke all on function public.vpcl_admin_set_sanction(text,timestamptz,text)
  from public, anon;
grant execute on function public.vpcl_admin_set_sanction(text,timestamptz,text)
  to authenticated;

-- Admin squad counts by club, EA ID based, no private IDs.
create or replace function public.vpcl_admin_squad_counts()
returns table (club text, players int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only the admin can see every squad count';
  end if;
  return query
  select pr.club, count(*)::int
  from public.profiles pr
  where pr.club is not null and pr.ea_id is not null
    and pr.role in ('Player','Manager')
  group by pr.club order by pr.club;
end;
$$;
revoke all on function public.vpcl_admin_squad_counts() from public, anon;
grant execute on function public.vpcl_admin_squad_counts() to authenticated;

alter table public.vpcl_market_state enable row level security;
alter table public.vpcl_signing_offers enable row level security;
alter table public.vpcl_release_requests enable row level security;
alter table public.vpcl_squad_movements enable row level security;

-- Market state: signed-in users read it, nobody writes directly.
drop policy if exists "market state read signed in" on public.vpcl_market_state;
create policy "market state read signed in" on public.vpcl_market_state
  for select to authenticated using (true);

drop policy if exists "offers read own" on public.vpcl_signing_offers;
create policy "offers read own" on public.vpcl_signing_offers for select
  using (public.is_admin() or player_id = auth.uid()
         or public.is_approved_manager(club));

drop policy if exists "releases read own" on public.vpcl_release_requests;
create policy "releases read own" on public.vpcl_release_requests for select
  using (public.is_admin() or player_id = auth.uid()
         or public.is_approved_manager(club));

drop policy if exists "movements read own" on public.vpcl_squad_movements;
create policy "movements read own" on public.vpcl_squad_movements for select
  using (public.is_admin() or player_id = auth.uid()
         or (club is not null and public.is_approved_manager(club)));

-- All writes go through the RPCs above; direct table writes are
-- revoked so the closed market, the 25 cap and the authorised
-- release cannot be bypassed with a hand-written REST request.
revoke all on public.vpcl_market_state from anon, authenticated;
revoke all on public.vpcl_signing_offers from anon, authenticated;
revoke all on public.vpcl_release_requests from anon, authenticated;
revoke all on public.vpcl_squad_movements from anon, authenticated;
grant select on public.vpcl_market_state to authenticated;
grant select on public.vpcl_signing_offers to authenticated;
grant select on public.vpcl_release_requests to authenticated;
grant select on public.vpcl_squad_movements to authenticated;
grant select, insert, update, delete on public.vpcl_market_state to service_role;
grant select, insert, update, delete on public.vpcl_signing_offers to service_role;
grant select, insert, update, delete on public.vpcl_release_requests to service_role;
grant select, insert, update, delete on public.vpcl_squad_movements to service_role;

comment on table public.vpcl_market_state is
  'Season VII closed market switch: only the admin opens/closes it, optionally with dates. Closed by default.';
comment on table public.vpcl_signing_offers is
  'Signing offer from a club manager to a free registered player; the player accepts/rejects before joining. EA ID shown, VPCL ID never.';
comment on table public.vpcl_release_requests is
  'Release requested by a manager, pending admin authorisation; only authorising frees the player and cancels future contracts.';
comment on table public.vpcl_squad_movements is
  'History of market moves and admin corrections, with sanction warnings. Nothing sanctions automatically.';

notify pgrst, 'reload schema';
