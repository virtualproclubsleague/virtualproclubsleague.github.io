-- VPCL registration attempts (2026-12-24). Idempotent.
-- Run in Supabase SQL Editor (project vpcl).
--
-- Why: Didac (only admin) must see people who are TRYING to register,
-- including attempts that never become a profile (captcha not completed,
-- signup rejected, email confirmation still pending). The website logs one
-- row per step; the admin panel groups them by attempt_key and shows the
-- latest state first, with every field editable by the admin.
--
-- Privacy/security:
-- * Anyone may INSERT an attempt (that is the point: they have no account
--   yet), but nobody except Didac/admin may read, edit or delete attempts.
-- * No password is ever sent or stored here.
-- * Length/status checks limit junk; the admin can delete/ignore rows.

create extension if not exists pgcrypto;

create table if not exists public.registration_attempts (
  id uuid primary key default gen_random_uuid(),
  attempt_key text not null,
  status text not null default 'Trying'
    check (status in ('Trying','Captcha pending','Submitted',
      'Email confirmation pending','Account created','Failed',
      'Approved','Rejected','Ignored')),
  email text,
  ea_id text,
  club text,
  situation text,
  country text,
  positions text[],
  identity_type text,
  platform text,
  platform_id text,
  platform_state text,
  claim_club boolean not null default false,
  player_bot_id text,
  bot_id text,
  discord text,
  twitter text,
  instagram text,
  phone text,
  error text,
  source_url text,
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint registration_attempts_attempt_key_len
    check (char_length(attempt_key) between 8 and 80),
  constraint registration_attempts_email_len
    check (email is null or char_length(email) <= 254),
  constraint registration_attempts_text_len check (
    coalesce(char_length(ea_id),0) <= 120 and
    coalesce(char_length(club),0) <= 160 and
    coalesce(char_length(situation),0) <= 80 and
    coalesce(char_length(country),0) <= 80 and
    coalesce(char_length(identity_type),0) <= 30 and
    coalesce(char_length(platform),0) <= 30 and
    coalesce(char_length(platform_id),0) <= 160 and
    coalesce(char_length(platform_state),0) <= 60 and
    coalesce(char_length(player_bot_id),0) <= 80 and
    coalesce(char_length(bot_id),0) <= 80 and
    coalesce(char_length(discord),0) <= 160 and
    coalesce(char_length(twitter),0) <= 160 and
    coalesce(char_length(instagram),0) <= 160 and
    coalesce(char_length(phone),0) <= 60 and
    coalesce(char_length(error),0) <= 500 and
    coalesce(char_length(source_url),0) <= 500 and
    coalesce(char_length(admin_notes),0) <= 2000
  )
);

create index if not exists registration_attempts_created_idx
  on public.registration_attempts (created_at desc);
create index if not exists registration_attempts_key_idx
  on public.registration_attempts (attempt_key, created_at desc);
create index if not exists registration_attempts_status_idx
  on public.registration_attempts (status, created_at desc);

alter table public.registration_attempts enable row level security;

do $$
declare pol record;
begin
  for pol in select policyname from pg_policies
             where schemaname='public' and tablename='registration_attempts'
  loop
    execute format('drop policy if exists %I on public.registration_attempts', pol.policyname);
  end loop;
end $$;

-- Public insert only, and only for the states the website itself reports.
-- Approved/Rejected/Ignored are admin decisions and cannot be forged.
create policy registration_attempts_public_insert
  on public.registration_attempts for insert
  to anon, authenticated
  with check (status in ('Trying','Captcha pending','Submitted',
    'Email confirmation pending','Account created','Failed'));

-- Didac/admin only: read, edit everything, delete.
create policy registration_attempts_admin_select
  on public.registration_attempts for select
  to authenticated using (public.is_admin());
create policy registration_attempts_admin_update
  on public.registration_attempts for update
  to authenticated using (public.is_admin()) with check (public.is_admin());
create policy registration_attempts_admin_delete
  on public.registration_attempts for delete
  to authenticated using (public.is_admin());

revoke all on table public.registration_attempts from anon, authenticated;
grant insert (
  attempt_key,status,email,ea_id,club,situation,country,positions,
  identity_type,platform,platform_id,platform_state,claim_club,
  player_bot_id,bot_id,discord,twitter,instagram,phone,error,source_url
) on public.registration_attempts to anon, authenticated;
grant select, update, delete on table public.registration_attempts to authenticated;
grant select, insert, update, delete on table public.registration_attempts to service_role;

-- Make sure every existing auth signup already has a visible profile row,
-- so nobody who registered is missing from the admin panel.
insert into public.profiles (id,email,vpcl_id,role,link_state,email_approved)
select u.id,u.email,'VPCL-'||upper(substr(md5(u.id::text||u.email),1,6)),
       'Player','Pending approval',false
from auth.users u
where not exists (select 1 from public.profiles p where p.id=u.id)
on conflict do nothing;

-- Verification (read-only):
-- select status,count(*) from public.registration_attempts group by status;
-- select created_at,status,email,ea_id,club,error
--   from public.registration_attempts order by created_at desc limit 20;
