-- One summary per current, lower-ranked member with a history.
-- Reasons remain exclusive to the individually authorized history RPC.
create or replace function public.server_moderation_center(p_server uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  viewer_rank integer;
begin
  perform private.assert_aal2();
  if viewer is null or not coalesce(public.is_server_member(p_server), false)
    or not coalesce(public.has_server_permission(p_server,'moderate_members'), false)
  then raise exception 'missing_permission:moderate_members'; end if;
  viewer_rank := private.server_role_position(p_server,viewer);
  return (
    with stats as (
      select member_id, max(id) as latest,
        count(*) filter (where action='warn') as warnings,
        max(id) filter (where action in ('mute','unmute')) as last_timeout
      from private.member_actions
      where server_id=p_server and member_id<>viewer
      group by member_id
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', stats.member_id, 'warnings', stats.warnings,
      'action', last_event.action, 'created_at', last_event.created_at,
      'until', case when timeout.action='mute' and timeout.expires_at>now() then timeout.expires_at end
    ) order by stats.latest desc), '[]'::jsonb)
    from stats
    join public.server_members sm on sm.server_id=p_server and sm.user_id=stats.member_id
    join private.member_actions last_event on last_event.id=stats.latest
    left join private.member_actions timeout on timeout.id=stats.last_timeout
    where private.server_role_position(p_server,stats.member_id)<viewer_rank
  );
end $$;
revoke all on function public.server_moderation_center(uuid) from public, anon;
grant execute on function public.server_moderation_center(uuid) to authenticated;
