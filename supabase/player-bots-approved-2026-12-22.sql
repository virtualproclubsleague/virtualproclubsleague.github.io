-- Player bots approved 2026-12-22 (applied live in Supabase; kept here as record).
-- 1,063 existing bots approved. The remaining VPCL players (1,544 calculated
-- memberships) and 27 Season VI clubs without verified EA Clubs squads are
-- pending after the EA rate limit; do not invent them.
alter table public.player_placeholders
  add column if not exists link_state text not null default 'Approved',
  add column if not exists approved_at timestamptz;
update public.player_placeholders
   set link_state='Approved', approved_at=coalesce(approved_at, now());
-- When a real person claims/assigns an approved bot (claimed_by goes from
-- null to their user), the bot row is deleted after its data is copied.
create or replace function public.delete_claimed_player_bot()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if old.claimed_by is null and new.claimed_by is not null then
    delete from public.player_placeholders where bot_id=new.bot_id;
  end if;
  return new;
end $$;
drop trigger if exists trg_delete_claimed_player_bot on public.player_placeholders;
create trigger trg_delete_claimed_player_bot
  after update of claimed_by on public.player_placeholders
  for each row execute function public.delete_claimed_player_bot();
