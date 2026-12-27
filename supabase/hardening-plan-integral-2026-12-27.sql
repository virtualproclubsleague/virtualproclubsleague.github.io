-- VPCL plan integral hardening (2026-12-27). Idempotent.
-- Run in Supabase SQL Editor. Does NOT touch normativa/comunicados.
-- 1) Admin audit log (who changed fixtures/results, before/after).
create table if not exists public.vpcl_admin_audit (
  id bigint generated always as identity primary key,
  actor uuid, table_name text not null, row_id text,
  action text not null, old_data jsonb, new_data jsonb,
  created_at timestamptz not null default now()
);
alter table public.vpcl_admin_audit enable row level security;
drop policy if exists "audit admin read" on public.vpcl_admin_audit;
create policy "audit admin read" on public.vpcl_admin_audit
  for select using (public.is_admin());
revoke all on public.vpcl_admin_audit from anon, authenticated;
grant select on public.vpcl_admin_audit to authenticated;

create or replace function public.vpcl_audit_change()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.vpcl_admin_audit(actor,table_name,row_id,action,old_data,new_data)
  values (auth.uid(), tg_table_name,
    coalesce((case when tg_op='DELETE' then old.id else new.id end)::text,''),
    tg_op,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new,old);
end $$;

do $$ begin
  if to_regclass('public.vpcl_fixtures') is not null then
    drop trigger if exists vpcl_audit_fixtures on public.vpcl_fixtures;
    create trigger vpcl_audit_fixtures after insert or update or delete
      on public.vpcl_fixtures for each row execute function public.vpcl_audit_change();
  end if;
end $$;

-- 2) EA Sync completion state: a stored match without player stats is
--    incomplete and must be retried, never treated as done.
alter table public.vpcl_ea_matches
  add column if not exists sync_state text not null default 'complete'
  check (sync_state in ('detected','incomplete','complete','error'));
create index if not exists vpcl_ea_matches_sync_state_idx
  on public.vpcl_ea_matches(sync_state) where sync_state <> 'complete';

-- 3) Retention: pageviews 180 days, registration attempts 90 days.
create or replace function public.vpcl_retention_cleanup()
returns void language plpgsql security definer set search_path=public as $$
begin
  if to_regclass('public.vpcl_pageviews') is not null then
    delete from public.vpcl_pageviews where created_at < now() - interval '180 days';
  end if;
  if to_regclass('public.registration_attempts') is not null then
    delete from public.registration_attempts where created_at < now() - interval '90 days';
  end if;
end $$;
revoke all on function public.vpcl_retention_cleanup() from public, anon, authenticated;
-- Schedule daily if pg_cron exists (no-op otherwise):
do $$ begin
  if exists (select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('vpcl-retention','17 4 * * *',
      'select public.vpcl_retention_cleanup()');
  end if;
exception when others then null; end $$;

-- 4) Call-up closure re-asserted in DB (kickoff-30m, manager cannot move it):
--    trigger vpcl_callup_guard/vpcl_contract_guard already enforce this;
--    this index speeds the guard lookups.
create index if not exists vpcl_callups_closes_idx on public.vpcl_callups(closes_at);

notify pgrst, 'reload schema';

-- P0 call-ups: player answer also closes at -30m, accepted identity frozen,
-- closes_at not null, reschedule moves closure, server timestamps.
alter table public.vpcl_callups add column if not exists closes_at_overridden boolean not null default false;
update public.vpcl_callups c set closes_at=f.scheduled_at-interval '30 minutes'
 from public.vpcl_fixtures f where f.id=c.fixture_id and not c.closes_at_overridden
 and c.closes_at is distinct from f.scheduled_at-interval '30 minutes';
alter table public.vpcl_callups alter column closes_at set not null;
create or replace function public.vpcl_fixture_reschedule_callups()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.scheduled_at is distinct from old.scheduled_at then
  update public.vpcl_callups set closes_at=new.scheduled_at-interval '30 minutes',
   updated_at=clock_timestamp() where fixture_id=new.id and not closes_at_overridden;
 end if; return new;
end $$;
drop trigger if exists vpcl_fixture_reschedule_callups on public.vpcl_fixtures;
create trigger vpcl_fixture_reschedule_callups after update of scheduled_at
 on public.vpcl_fixtures for each row execute function public.vpcl_fixture_reschedule_callups();
create or replace function public.vpcl_contract_deadline_freeze()
returns trigger language plpgsql security definer set search_path=public as $$
declare cu public.vpcl_callups; v_now timestamptz:=clock_timestamp();
begin
 select * into cu from public.vpcl_callups where id=new.callup_id for share;
 if not found then raise exception 'Call-up not found'; end if;
 if tg_op='INSERT' then new.sent_at:=v_now; new.created_at:=v_now; new.responded_at:=null; end if;
 if public.is_admin() or auth.uid() is null then return new; end if;
 if v_now>=cu.closes_at then raise exception 'Call-up closed 30 minutes before kickoff; only the admin can change it now'; end if;
 if tg_op='UPDATE' and old.status='accepted' and
   (new.profile_id is distinct from old.profile_id or new.ea_id is distinct from old.ea_id
    or new.position is distinct from old.position or new.squad_role is distinct from old.squad_role
    or new.slot is distinct from old.slot)
 then new.status:='pending'; new.responded_at:=null; end if;
 if new.status<>'cancelled' and not exists(select 1 from public.profiles pr
   where pr.id=new.profile_id and pr.club=cu.club and pr.link_state='Approved'
   and lower(btrim(pr.ea_id))=lower(btrim(new.ea_id)))
 then raise exception 'That player is not an approved member of this club squad'; end if;
 return new;
end $$;
drop trigger if exists vpcl_contract_deadline_freeze on public.vpcl_callup_contracts;
create trigger vpcl_contract_deadline_freeze before insert or update
 on public.vpcl_callup_contracts for each row execute function public.vpcl_contract_deadline_freeze();

-- P0 EA sync lease + per-fixture state (Edge Function must claim lease).
update public.vpcl_ea_sync_runs set status='error',finished_at=coalesce(finished_at,now())
 where status='running' and started_at<now()-interval '15 minutes';
alter table public.vpcl_ea_sync_runs add column if not exists heartbeat_at timestamptz,
 add column if not exists worker_id text;
create unique index if not exists vpcl_ea_sync_one_running
 on public.vpcl_ea_sync_runs ((true)) where status='running';
alter table public.vpcl_fixtures add column if not exists ea_sync_state text not null default 'pending',
 add column if not exists ea_sync_attempts int not null default 0,
 add column if not exists ea_last_attempt_at timestamptz,
 add column if not exists ea_last_error text,
 add column if not exists ea_next_retry_at timestamptz;

-- Migrations ledger + backup manifest.
create table if not exists public.vpcl_migrations(name text primary key,applied_at timestamptz not null default now(),note text);
alter table public.vpcl_migrations enable row level security;
revoke all on public.vpcl_migrations from anon,authenticated;
insert into public.vpcl_migrations(name) values('2026-12-27-hardening') on conflict do nothing;
create table if not exists public.vpcl_backup_manifest(
 id bigint generated always as identity primary key,taken_at timestamptz not null default now(),
 kind text not null check(kind in('logical_dump','supabase_auto','restore_drill')),
 location text,sha256 text,size_bytes bigint,ok boolean not null default false,note text);
alter table public.vpcl_backup_manifest enable row level security;
drop policy if exists "backup manifest admin read" on public.vpcl_backup_manifest;
create policy "backup manifest admin read" on public.vpcl_backup_manifest for select to authenticated using(public.is_admin());
revoke all on public.vpcl_backup_manifest from anon,authenticated;
grant select on public.vpcl_backup_manifest to authenticated;
notify pgrst,'reload schema';
