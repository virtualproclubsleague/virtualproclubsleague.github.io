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
