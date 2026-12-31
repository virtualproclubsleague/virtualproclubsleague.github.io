-- VPCL player profile photos with admin verification (2026-12-31).
-- A player uploads to a PRIVATE pending bucket. Nothing is public until
-- Didac (the only admin) approves it in #admin; approval copies the image
-- to the public approved bucket. Rejection deletes the pending image.
-- Run once in the Supabase SQL Editor. Idempotent.

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values
  ('player-photos-pending','player-photos-pending',false,5242880,
   array['image/jpeg','image/png','image/webp']),
  ('player-photos-approved','player-photos-approved',true,5242880,
   array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public=excluded.public,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

create table if not exists public.player_profile_photos (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  ea_id_norm text,
  vpcl_id text,
  approved_path text,
  pending_path text,
  status text not null default 'none'
    check (status in ('none','pending','approved','rejected')),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
create index if not exists player_profile_photos_ea_idx
  on public.player_profile_photos (ea_id_norm) where approved_path is not null;
create index if not exists player_profile_photos_vpcl_idx
  on public.player_profile_photos (vpcl_id) where approved_path is not null;
create index if not exists player_profile_photos_pending_idx
  on public.player_profile_photos (submitted_at) where status='pending';

alter table public.player_profile_photos enable row level security;
drop policy if exists player_photos_select_own_or_admin on public.player_profile_photos;
create policy player_photos_select_own_or_admin
  on public.player_profile_photos for select
  using (auth.uid()=profile_id or public.is_admin());
-- No direct insert/update/delete for authenticated: RPCs below are the
-- only write route, so a player can never mark their own photo approved.
revoke all on table public.player_profile_photos from anon, authenticated;
grant select on table public.player_profile_photos to authenticated;
grant select, insert, update, delete on table public.player_profile_photos to service_role;

-- Public route: approved photos only, no pending path/status exposed.
create or replace view public.public_player_photos as
  select ea_id_norm, vpcl_id, approved_path
  from public.player_profile_photos
  where status='approved' and approved_path is not null;
revoke all on table public.public_player_photos from public;
grant select on table public.public_player_photos to anon, authenticated;

create or replace function public.submit_profile_photo(p_pending_path text)
returns public.player_profile_photos
language plpgsql security definer set search_path=public as $$
declare pr public.profiles; row public.player_profile_photos;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if p_pending_path is null
     or p_pending_path not like auth.uid()::text || '/%'
     or p_pending_path like '%..%' then
    raise exception 'Invalid photo path';
  end if;
  select * into pr from public.profiles where id=auth.uid();
  if not found then raise exception 'Profile not found'; end if;
  insert into public.player_profile_photos as ph
    (profile_id,ea_id_norm,vpcl_id,pending_path,status,submitted_at,reviewed_at,reviewed_by,updated_at)
  values (auth.uid(),lower(btrim(coalesce(pr.ea_id,''))),pr.vpcl_id,
          p_pending_path,'pending',now(),null,null,now())
  on conflict (profile_id) do update set
    ea_id_norm=excluded.ea_id_norm, vpcl_id=excluded.vpcl_id,
    pending_path=excluded.pending_path, status='pending',
    submitted_at=now(), reviewed_at=null, reviewed_by=null, updated_at=now()
  returning * into row;
  return row;
end $$;

create or replace function public.review_profile_photo(
  p_profile_id uuid, p_approve boolean, p_approved_path text default null)
returns public.player_profile_photos
language plpgsql security definer set search_path=public as $$
declare row public.player_profile_photos;
begin
  if not public.is_admin() then
    raise exception 'Only Didac (admin) can verify profile photos';
  end if;
  select * into row from public.player_profile_photos
   where profile_id=p_profile_id for update;
  if not found or row.status<>'pending' or row.pending_path is null then
    raise exception 'No pending photo for this player';
  end if;
  if p_approve then
    if p_approved_path is null
       or p_approved_path not like p_profile_id::text || '/%' then
      raise exception 'Invalid approved photo path';
    end if;
    update public.player_profile_photos set
      approved_path=p_approved_path, pending_path=null, status='approved',
      reviewed_at=now(), reviewed_by=auth.uid(), updated_at=now()
    where profile_id=p_profile_id returning * into row;
  else
    update public.player_profile_photos set
      pending_path=null, status='rejected',
      reviewed_at=now(), reviewed_by=auth.uid(), updated_at=now()
    where profile_id=p_profile_id returning * into row;
  end if;
  return row;
end $$;

create or replace function public.remove_profile_photo(p_kind text)
returns public.player_profile_photos
language plpgsql security definer set search_path=public as $$
declare row public.player_profile_photos;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if p_kind='pending' then
    update public.player_profile_photos set pending_path=null,
      status=case when approved_path is not null then 'approved' else 'none' end,
      updated_at=now()
    where profile_id=auth.uid() returning * into row;
  elsif p_kind='approved' then
    update public.player_profile_photos set approved_path=null,
      status=case when pending_path is not null then 'pending' else 'none' end,
      updated_at=now()
    where profile_id=auth.uid() returning * into row;
  else
    raise exception 'Invalid photo kind';
  end if;
  return row;
end $$;

revoke all on function public.submit_profile_photo(text) from public, anon;
revoke all on function public.review_profile_photo(uuid,boolean,text) from public, anon;
revoke all on function public.remove_profile_photo(text) from public, anon;
grant execute on function public.submit_profile_photo(text) to authenticated;
grant execute on function public.review_profile_photo(uuid,boolean,text) to authenticated;
grant execute on function public.remove_profile_photo(text) to authenticated;

-- Storage RLS. Pending: owner folder or admin only, never public.
-- Approved: public read (bucket is public); only admin writes a verified
-- copy, owner/admin may delete their own approved file.
do $$
declare pol record;
begin
  for pol in select policyname from pg_policies
             where schemaname='storage' and tablename='objects'
               and policyname like 'vpcl_player_photo_%'
  loop
    execute format('drop policy if exists %I on storage.objects', pol.policyname);
  end loop;
end $$;

create policy vpcl_player_photo_pending_select on storage.objects for select
  using (bucket_id='player-photos-pending'
         and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));
create policy vpcl_player_photo_pending_insert on storage.objects for insert
  with check (bucket_id='player-photos-pending'
              and (storage.foldername(name))[1]=auth.uid()::text);
create policy vpcl_player_photo_pending_update on storage.objects for update
  using (bucket_id='player-photos-pending'
         and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()))
  with check (bucket_id='player-photos-pending'
              and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));
create policy vpcl_player_photo_pending_delete on storage.objects for delete
  using (bucket_id='player-photos-pending'
         and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));

create policy vpcl_player_photo_approved_select on storage.objects for select
  using (bucket_id='player-photos-approved');
create policy vpcl_player_photo_approved_insert on storage.objects for insert
  with check (bucket_id='player-photos-approved' and public.is_admin());
create policy vpcl_player_photo_approved_update on storage.objects for update
  using (bucket_id='player-photos-approved' and public.is_admin())
  with check (bucket_id='player-photos-approved' and public.is_admin());
create policy vpcl_player_photo_approved_delete on storage.objects for delete
  using (bucket_id='player-photos-approved'
         and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));

-- Verification (read-only):
-- select id,public from storage.buckets where id like 'player-photos-%';
-- select status,count(*) from public.player_profile_photos group by status;
