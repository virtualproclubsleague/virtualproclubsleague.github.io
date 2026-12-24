-- VPCL own web analytics (no cookies, no third-party tracker).
-- Run once in the Supabase SQL Editor (project vpcl).
-- Raw rows are insert-only for the public key; only aggregates are readable
-- through vpcl_traffic_report(), which the daily 17:00 report uses.

create table if not exists public.vpcl_pageviews (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  session_id uuid not null,
  is_new_session boolean not null default false,
  path text not null check (char_length(path) between 1 and 200),
  route text not null check (char_length(route) between 1 and 120),
  referrer_host text check (referrer_host is null or char_length(referrer_host) <= 120),
  utm_source text check (utm_source is null or char_length(utm_source) <= 60),
  language text check (language is null or char_length(language) <= 10),
  device text not null default 'desktop' check (device in ('mobile', 'tablet', 'desktop'))
);

create index if not exists vpcl_pageviews_created_at_idx
  on public.vpcl_pageviews (created_at desc);
create index if not exists vpcl_pageviews_session_idx
  on public.vpcl_pageviews (session_id);

alter table public.vpcl_pageviews enable row level security;

drop policy if exists "vpcl_pageviews anon insert" on public.vpcl_pageviews;
create policy "vpcl_pageviews anon insert"
  on public.vpcl_pageviews for insert
  to anon, authenticated
  with check (true);

revoke all on public.vpcl_pageviews from anon, authenticated;
grant insert on public.vpcl_pageviews to anon, authenticated;

create or replace function public.vpcl_traffic_report(p_days int default 8)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_days int := greatest(1, least(coalesce(p_days, 8), 31));
  v_result jsonb;
begin
  delete from public.vpcl_pageviews where created_at < now() - interval '180 days';

  select jsonb_build_object(
    'generated_at', now(),
    'timezone', 'Europe/Madrid',
    'note', 'sessions are tab sessions (approx. visits/people); no cookies or persistent visitor id',
    'last_24h', (
      select jsonb_build_object(
        'pageviews', count(*),
        'sessions', count(distinct session_id))
      from public.vpcl_pageviews
      where created_at >= now() - interval '24 hours'
    ),
    'days', coalesce((
      select jsonb_agg(d order by d.day desc) from (
        select
          (created_at at time zone 'Europe/Madrid')::date as day,
          count(*) as pageviews,
          count(distinct session_id) as sessions
        from public.vpcl_pageviews
        where created_at >= (now() at time zone 'Europe/Madrid')::date - (v_days - 1)
        group by 1
      ) d
    ), '[]'::jsonb),
    'top_routes_7d', coalesce((
      select jsonb_agg(r order by r.pageviews desc) from (
        select route, count(*) as pageviews, count(distinct session_id) as sessions
        from public.vpcl_pageviews
        where created_at >= now() - interval '7 days'
        group by route order by pageviews desc limit 10
      ) r
    ), '[]'::jsonb),
    'top_referrers_7d', coalesce((
      select jsonb_agg(r order by r.pageviews desc) from (
        select coalesce(nullif(referrer_host, ''), '(direct)') as referrer,
               count(*) as pageviews, count(distinct session_id) as sessions
        from public.vpcl_pageviews
        where created_at >= now() - interval '7 days'
        group by 1 order by pageviews desc limit 10
      ) r
    ), '[]'::jsonb),
    'devices_7d', coalesce((
      select jsonb_agg(r order by r.pageviews desc) from (
        select device, count(*) as pageviews, count(distinct session_id) as sessions
        from public.vpcl_pageviews
        where created_at >= now() - interval '7 days'
        group by device order by pageviews desc
      ) r
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.vpcl_traffic_report(int) from public;
grant execute on function public.vpcl_traffic_report(int) to anon, authenticated;
