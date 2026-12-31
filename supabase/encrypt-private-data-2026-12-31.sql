-- VPCL maximum private-data encryption (Didac, 31 Dec 2026).
-- Run ONCE in Supabase SQL Editor, project vpcl (zlekvukjmjuxslxpacio).
-- Idempotent: safe to run again; an existing Vault key is never replaced.
--
-- What this does:
-- * Passwords are NOT stored by VPCL at all. Supabase Auth stores only a
--   bcrypt hash; nobody (not even Didac/admin) can read a password back.
--   The website now requires 12+ characters for register/reset.
-- * Duplicate copies of email + Discord/X/Instagram/phone in profiles,
--   private_contacts and registration_attempts are encrypted with
--   AES-256 (pgcrypto PGP symmetric, random salt/IV per value). The
--   48-byte random key lives only in Supabase Vault, never in the repo,
--   website or browser.
-- * Plaintext columns are nulled / replaced with '[encrypted]' by
--   triggers on every insert/update, including existing rows.
-- * Decryption happens only inside security-definer RPCs: the owner for
--   their own contacts, Didac/admin for admin_private_data and
--   registration attempts. Direct SELECT of sensitive/encrypted columns
--   is revoked from anon/authenticated.
-- * The login email inside auth.users must remain readable by Supabase
--   Auth itself (login + password reset); it is not exposed via the API
--   and the platform encrypts storage at rest. Every VPCL copy is
--   encrypted by this migration.
-- * Anyone with Supabase project-owner / service-role / SQL Editor
--   access can still administer the database; that is Didac's account.
--   Protect it with 2FA (already enabled 27 Dec 2026).

create extension if not exists pgcrypto;
create schema if not exists vpcl_private;
revoke all on schema vpcl_private from public, anon, authenticated;

-- 1. Vault key (created once, never rotated/replaced by reruns).
do $$
begin
  if not exists (select 1 from vault.secrets where name='vpcl_private_data_key') then
    perform vault.create_secret(
      encode(gen_random_bytes(48),'base64'),
      'vpcl_private_data_key',
      'VPCL AES-256 key for email/private contacts. Do not delete: encrypted data cannot be recovered without it.');
  end if;
end $$;

create or replace function vpcl_private.key()
returns text language sql stable security definer
set search_path = public, extensions, vault as $$
  select decrypted_secret from vault.decrypted_secrets
  where name='vpcl_private_data_key' limit 1;
$$;
create or replace function vpcl_private.enc(p text)
returns bytea language sql volatile security definer
set search_path = public, extensions, vault, vpcl_private as $$
  select case when p is null or btrim(p)='' then null
    else pgp_sym_encrypt(p, vpcl_private.key(),
      'cipher-algo=aes256,compress-algo=0,s2k-mode=3,s2k-count=65011712')
  end;
$$;
create or replace function vpcl_private.dec(p bytea)
returns text language plpgsql stable security definer
set search_path = public, extensions, vault, vpcl_private as $$
begin
  if p is null then return null; end if;
  begin
    return pgp_sym_decrypt(p, vpcl_private.key());
  exception when others then
    return null;
  end;
end $$;
create or replace function vpcl_private.email_hash(p text)
returns text language sql immutable security definer
set search_path = public, extensions as $$
  select case when p is null or btrim(p)='' then null
    else encode(digest(lower(btrim(p)),'sha256'),'hex') end;
$$;
revoke all on function vpcl_private.key(), vpcl_private.enc(text),
  vpcl_private.dec(bytea), vpcl_private.email_hash(text)
  from public, anon, authenticated;

-- 2. Encrypted columns.
alter table public.profiles
  add column if not exists email_enc bytea,
  add column if not exists email_hash text,
  add column if not exists discord_enc bytea,
  add column if not exists twitter_enc bytea,
  add column if not exists instagram_enc bytea,
  add column if not exists phone_enc bytea;
alter table public.private_contacts
  add column if not exists discord_enc bytea,
  add column if not exists twitter_enc bytea,
  add column if not exists instagram_enc bytea,
  add column if not exists phone_enc bytea;
alter table public.registration_attempts
  add column if not exists email_enc bytea,
  add column if not exists email_hash text,
  add column if not exists discord_enc bytea,
  add column if not exists twitter_enc bytea,
  add column if not exists instagram_enc bytea,
  add column if not exists phone_enc bytea;
create index if not exists profiles_email_hash_idx
  on public.profiles(email_hash);
create index if not exists registration_attempts_email_hash_idx
  on public.registration_attempts(email_hash);

-- 3. Sole-admin identity by user id (no email needed for is_admin).
create table if not exists vpcl_private.admin_identity (
  user_id uuid primary key
);
revoke all on table vpcl_private.admin_identity
  from public, anon, authenticated;
insert into vpcl_private.admin_identity(user_id)
select id from public.profiles where role='admin'
on conflict (user_id) do nothing;

create or replace function public.is_admin() returns boolean
language sql stable security definer
set search_path = public, vpcl_private as $$
  select exists (
    select 1 from public.profiles p
    join vpcl_private.admin_identity a on a.user_id=p.id
    where p.id=auth.uid() and p.role='admin'
  );
$$;

-- 4. Encrypt-on-write triggers. Names start with aaa_ so they run before
--    protect_profile_privileges (Postgres fires same-timing triggers in
--    alphabetical order): the guard then compares email_hash, never text.
create or replace function public.aaa_encrypt_profile_private()
returns trigger language plpgsql security definer
set search_path = public, extensions, vault, vpcl_private as $$
begin
  if new.email is not null and new.email <> '[encrypted]' then
    new.email_enc := vpcl_private.enc(btrim(new.email));
    new.email_hash := vpcl_private.email_hash(new.email);
    new.email := '[encrypted]';
  end if;
  if new.discord is not null then
    new.discord_enc := vpcl_private.enc(new.discord); new.discord := null;
  end if;
  if new.twitter is not null then
    new.twitter_enc := vpcl_private.enc(new.twitter); new.twitter := null;
  end if;
  if new.instagram is not null then
    new.instagram_enc := vpcl_private.enc(new.instagram); new.instagram := null;
  end if;
  if new.phone is not null then
    new.phone_enc := vpcl_private.enc(new.phone); new.phone := null;
  end if;
  return new;
end $$;
drop trigger if exists aaa_encrypt_profile_private on public.profiles;
create trigger aaa_encrypt_profile_private
  before insert or update on public.profiles
  for each row execute function public.aaa_encrypt_profile_private();

create or replace function public.aaa_encrypt_private_contacts()
returns trigger language plpgsql security definer
set search_path = public, extensions, vault, vpcl_private as $$
begin
  if new.discord is not null then
    new.discord_enc := vpcl_private.enc(new.discord); new.discord := null;
  end if;
  if new.twitter is not null then
    new.twitter_enc := vpcl_private.enc(new.twitter); new.twitter := null;
  end if;
  if new.instagram is not null then
    new.instagram_enc := vpcl_private.enc(new.instagram); new.instagram := null;
  end if;
  if new.phone is not null then
    new.phone_enc := vpcl_private.enc(new.phone); new.phone := null;
  end if;
  return new;
end $$;
drop trigger if exists aaa_encrypt_private_contacts on public.private_contacts;
create trigger aaa_encrypt_private_contacts
  before insert or update on public.private_contacts
  for each row execute function public.aaa_encrypt_private_contacts();

create or replace function public.aaa_encrypt_registration_attempt()
returns trigger language plpgsql security definer
set search_path = public, extensions, vault, vpcl_private as $$
begin
  if new.email is not null then
    new.email_enc := vpcl_private.enc(btrim(new.email));
    new.email_hash := vpcl_private.email_hash(new.email);
    new.email := null;
  end if;
  if new.discord is not null then
    new.discord_enc := vpcl_private.enc(new.discord); new.discord := null;
  end if;
  if new.twitter is not null then
    new.twitter_enc := vpcl_private.enc(new.twitter); new.twitter := null;
  end if;
  if new.instagram is not null then
    new.instagram_enc := vpcl_private.enc(new.instagram); new.instagram := null;
  end if;
  if new.phone is not null then
    new.phone_enc := vpcl_private.enc(new.phone); new.phone := null;
  end if;
  return new;
end $$;
drop trigger if exists aaa_encrypt_registration_attempt
  on public.registration_attempts;
create trigger aaa_encrypt_registration_attempt
  before insert or update on public.registration_attempts
  for each row execute function public.aaa_encrypt_registration_attempt();
revoke all on function public.aaa_encrypt_profile_private(),
  public.aaa_encrypt_private_contacts(),
  public.aaa_encrypt_registration_attempt()
  from public, anon, authenticated;

-- 5. Profile guard: same rules as squad-market version, but email is
--    compared by hash and admin identity by user id (no plaintext email).
create or replace function public.protect_profile_privileges()
returns trigger language plpgsql security definer
set search_path = public, vpcl_private as $$
begin
  if new.role='admin' and old.role<>'admin'
     and not exists (select 1 from vpcl_private.admin_identity
                     where user_id=new.id) then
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
       or new.email_hash is distinct from old.email_hash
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
     or new.email_hash is distinct from old.email_hash then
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
end $$;

-- 6. Migrate every existing plaintext value (triggers encrypt + null).
update public.profiles set email=email
  where email is not null and email <> '[encrypted]';
update public.profiles set discord=discord, twitter=twitter,
  instagram=instagram, phone=phone
  where discord is not null or twitter is not null
     or instagram is not null or phone is not null;
update public.private_contacts set discord=discord, twitter=twitter,
  instagram=instagram, phone=phone
  where discord is not null or twitter is not null
     or instagram is not null or phone is not null;
update public.registration_attempts set email=email, discord=discord,
  twitter=twitter, instagram=instagram, phone=phone
  where email is not null or discord is not null or twitter is not null
     or instagram is not null or phone is not null;

-- 7. Decrypt-only-through-RPC routes.
create or replace function public.my_private_contacts()
returns table (discord text, twitter text, instagram text, phone text)
language plpgsql stable security definer
set search_path = public, extensions, vault, vpcl_private as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  return query
    select vpcl_private.dec(c.discord_enc), vpcl_private.dec(c.twitter_enc),
           vpcl_private.dec(c.instagram_enc), vpcl_private.dec(c.phone_enc)
    from public.private_contacts c where c.id=auth.uid();
end $$;
revoke all on function public.my_private_contacts() from public, anon;
grant execute on function public.my_private_contacts() to authenticated;

create or replace function public.save_private_contacts(
  p_id uuid, p_discord text, p_twitter text, p_instagram text, p_phone text)
returns void language plpgsql security definer
set search_path = public, extensions, vault, vpcl_private as $$
begin
  if auth.uid() is null or (auth.uid()<>p_id and not public.is_admin()) then
    raise exception 'Only the owner or Didac (admin) can save private contacts';
  end if;
  insert into public.private_contacts
    (id,discord,twitter,instagram,phone,updated_at)
  values (p_id,p_discord,p_twitter,p_instagram,p_phone,now())
  on conflict (id) do update set
    discord=excluded.discord, twitter=excluded.twitter,
    instagram=excluded.instagram, phone=excluded.phone,
    discord_enc=case when excluded.discord is null then null
                     else public.private_contacts.discord_enc end,
    twitter_enc=case when excluded.twitter is null then null
                     else public.private_contacts.twitter_enc end,
    instagram_enc=case when excluded.instagram is null then null
                       else public.private_contacts.instagram_enc end,
    phone_enc=case when excluded.phone is null then null
                   else public.private_contacts.phone_enc end,
    updated_at=now();
end $$;
revoke all on function public.save_private_contacts(uuid,text,text,text,text)
  from public, anon;
grant execute on function public.save_private_contacts(uuid,text,text,text,text)
  to authenticated;

create or replace function public.admin_private_data()
returns table (id uuid, email text, discord text, twitter text,
               instagram text, phone text)
language plpgsql stable security definer
set search_path = public, extensions, vault, vpcl_private as $$
begin
  if not public.is_admin() then
    raise exception 'Only Didac (admin) can access private data';
  end if;
  return query
    select p.id, vpcl_private.dec(p.email_enc),
      coalesce(vpcl_private.dec(c.discord_enc), vpcl_private.dec(p.discord_enc)),
      coalesce(vpcl_private.dec(c.twitter_enc), vpcl_private.dec(p.twitter_enc)),
      coalesce(vpcl_private.dec(c.instagram_enc), vpcl_private.dec(p.instagram_enc)),
      coalesce(vpcl_private.dec(c.phone_enc), vpcl_private.dec(p.phone_enc))
    from public.profiles p
    left join public.private_contacts c on c.id=p.id;
end $$;
revoke all on function public.admin_private_data() from public, anon;
grant execute on function public.admin_private_data() to authenticated;

create or replace function public.admin_registration_attempts(p_limit int default 300)
returns table (
  id uuid, attempt_key text, status text, email text, ea_id text,
  club text, situation text, country text, positions text[],
  identity_type text, platform text, platform_id text,
  platform_state text, claim_club boolean, player_bot_id text,
  bot_id text, discord text, twitter text, instagram text, phone text,
  error text, source_url text, admin_notes text,
  created_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer
set search_path = public, extensions, vault, vpcl_private as $$
begin
  if not public.is_admin() then
    raise exception 'Only Didac (admin) can access registration attempts';
  end if;
  return query
    select a.id, a.attempt_key, a.status, vpcl_private.dec(a.email_enc),
      a.ea_id, a.club, a.situation, a.country, a.positions,
      a.identity_type, a.platform, a.platform_id, a.platform_state,
      a.claim_club, a.player_bot_id, a.bot_id,
      vpcl_private.dec(a.discord_enc), vpcl_private.dec(a.twitter_enc),
      vpcl_private.dec(a.instagram_enc), vpcl_private.dec(a.phone_enc),
      a.error, a.source_url, a.admin_notes, a.created_at, a.updated_at
    from public.registration_attempts a
    order by a.created_at desc
    limit greatest(1, least(coalesce(p_limit,300), 1000));
end $$;
revoke all on function public.admin_registration_attempts(int)
  from public, anon;
grant execute on function public.admin_registration_attempts(int)
  to authenticated;

-- 8. Column grants: nobody can SELECT sensitive or encrypted columns
--    directly, even with a hand-written REST request.
revoke all on table public.profiles from anon, authenticated;
grant select (
  id,vpcl_id,ea_id,club,bot_id,ea_stats,role,link_state,created_at,
  situation,identity_type,platform,platform_id,platform_state,
  player_bot_id,positions,country,email_approved,email_approved_at
) on public.profiles to authenticated;
grant insert (
  id,email,vpcl_id,ea_id,club,bot_id,ea_stats,role,link_state,
  situation,identity_type,platform,platform_id,platform_state,
  player_bot_id,positions,country,email_approved,email_approved_at
) on public.profiles to authenticated;
grant update (
  email,vpcl_id,ea_id,club,bot_id,ea_stats,role,link_state,
  situation,identity_type,platform,platform_id,platform_state,
  player_bot_id,positions,country,email_approved,email_approved_at
) on public.profiles to authenticated;
grant delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.profiles to service_role;

revoke all on table public.private_contacts from anon, authenticated;
grant select (id,updated_at) on public.private_contacts to authenticated;
grant insert (id,discord,twitter,instagram,phone,updated_at)
  on public.private_contacts to authenticated;
grant update (discord,twitter,instagram,phone,updated_at)
  on public.private_contacts to authenticated;
grant delete on table public.private_contacts to authenticated;
grant select, insert, update, delete on table public.private_contacts
  to service_role;

revoke all on table public.registration_attempts from anon, authenticated;
grant insert (
  attempt_key,status,email,ea_id,club,situation,country,positions,
  identity_type,platform,platform_id,platform_state,claim_club,
  player_bot_id,bot_id,discord,twitter,instagram,phone,error,source_url
) on public.registration_attempts to anon, authenticated;
grant select (
  id,attempt_key,status,ea_id,club,situation,country,positions,
  identity_type,platform,platform_id,platform_state,claim_club,
  player_bot_id,bot_id,error,source_url,admin_notes,created_at,updated_at
) on public.registration_attempts to authenticated;
grant update (
  status,email,ea_id,club,situation,country,positions,identity_type,
  platform,platform_id,platform_state,claim_club,player_bot_id,bot_id,
  discord,twitter,instagram,phone,error,source_url,admin_notes,updated_at
) on public.registration_attempts to authenticated;
grant delete on table public.registration_attempts to authenticated;
grant select, insert, update, delete on table public.registration_attempts
  to service_role;

-- Verification (run after; every plaintext count must be 0):
-- select
--  (select count(*) from public.profiles
--     where email<>'[encrypted]' or discord is not null
--        or twitter is not null or instagram is not null
--        or phone is not null) as profiles_plaintext,
--  (select count(*) from public.private_contacts
--     where discord is not null or twitter is not null
--        or instagram is not null or phone is not null) as contacts_plaintext,
--  (select count(*) from public.registration_attempts
--     where email is not null or discord is not null
--        or twitter is not null or instagram is not null
--        or phone is not null) as attempts_plaintext,
--  (select count(*) from vault.secrets
--     where name='vpcl_private_data_key') as vault_key;
-- select has_column_privilege('authenticated','public.profiles','email','select')
--   as auth_can_select_email,
--        has_column_privilege('authenticated','public.profiles','email_enc','select')
--   as auth_can_select_email_enc,
--        has_column_privilege('anon','public.private_contacts','discord','select')
--   as anon_can_select_contacts;  -- all must be false
