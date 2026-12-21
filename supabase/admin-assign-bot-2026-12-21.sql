-- Didac (only admin) assigns/replaces a player bot account for a registered
-- player. Replacing frees the previous bot; the new bot replaces VPCL ID,
-- EA ID, club, positions and EA statistics on the profile and approves it.
create or replace function public.admin_assign_player_bot(p_profile_id uuid, p_bot_id text)
returns public.profiles language plpgsql security definer set search_path=public as $$
declare ph public.player_placeholders; pr public.profiles;
begin
  if not public.is_admin() then raise exception 'Only Didac (admin) can assign player bot accounts'; end if;
  select * into ph from public.player_placeholders where bot_id=p_bot_id for update;
  if not found then raise exception 'Player bot account not found'; end if;
  if ph.claimed_by is not null and ph.claimed_by<>p_profile_id then
    raise exception 'Player bot account already assigned to another account'; end if;
  select * into pr from public.profiles where id=p_profile_id for update;
  if not found then raise exception 'Profile not found'; end if;
  perform set_config('vpcl.claiming_bot','1',true);
  update public.player_placeholders set claimed_by=null,claimed_at=null,updated_at=now()
    where claimed_by=p_profile_id and bot_id<>p_bot_id;
  update public.player_placeholders set claimed_by=p_profile_id,
    claimed_at=coalesce(claimed_at,now()),updated_at=now() where bot_id=p_bot_id;
  update public.profiles set player_bot_id=ph.bot_id,vpcl_id=ph.vpcl_id,ea_id=ph.ea_id,
    club=ph.club,situation=case when ph.club is null then situation else 'I already have a club' end,
    positions=coalesce(ph.positions,positions),ea_stats=ph.ea_stats,
    link_state='Approved',email_approved=true,email_approved_at=coalesce(email_approved_at,now())
  where id=p_profile_id returning * into pr;
  return pr;
end $$;
revoke all on function public.admin_assign_player_bot(uuid,text) from public,anon;
grant execute on function public.admin_assign_player_bot(uuid,text) to authenticated;
notify pgrst,'reload schema';
