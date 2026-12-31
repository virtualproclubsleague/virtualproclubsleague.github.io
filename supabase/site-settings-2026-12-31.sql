-- VPCL website editor settings (Didac, 31 Dec 2026).
-- Public read so every visitor sees the published design/texts.
-- Only the admin (Didac) can write, from the Admin panel tab inside
-- the website. Nothing external is needed after this activation.
create table if not exists public.vpcl_site_settings (
  id int primary key check (id = 1),
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into public.vpcl_site_settings (id, settings)
values (1, '{}'::jsonb)
on conflict (id) do nothing;
alter table public.vpcl_site_settings enable row level security;
drop policy if exists "site settings public read" on public.vpcl_site_settings;
create policy "site settings public read" on public.vpcl_site_settings
  for select using (true);
drop policy if exists "site settings admin insert" on public.vpcl_site_settings;
create policy "site settings admin insert" on public.vpcl_site_settings
  for insert to authenticated with check (public.is_admin());
drop policy if exists "site settings admin update" on public.vpcl_site_settings;
create policy "site settings admin update" on public.vpcl_site_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.vpcl_site_settings from anon, authenticated;
grant select on public.vpcl_site_settings to anon, authenticated;
grant insert, update on public.vpcl_site_settings to authenticated;
grant select, insert, update, delete on public.vpcl_site_settings to service_role;
comment on table public.vpcl_site_settings is
  'Website editor: design/texts/sections published by Didac from #admin-panel. Public read, admin-only write.';
