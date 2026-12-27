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
