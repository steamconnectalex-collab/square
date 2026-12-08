-- Clean up temporary memberships when their voice heartbeat expires unexpectedly.
create or replace function private.aal2_impl__cleanup_stale_temporary_memberships(p_server uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  uid uuid := auth.uid();
  removed_count integer := 0;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.is_server_member(p_server) then raise exception 'not_member'; end if;

  with stale as (
    delete from public.voice_members vm
    using public.channels c
    where vm.channel_id = c.id
      and c.server_id = p_server
      and vm.seen_at < now() - interval '45 seconds'
    returning vm.user_id
  ), removed as (
    delete from public.server_members sm
    using stale
    where sm.server_id = p_server
      and sm.user_id = stale.user_id
      and sm.temporary_membership = true
      and sm.role = 'member'
      and not exists (
        select 1
        from public.voice_members active
        join public.channels ac on ac.id = active.channel_id
        where ac.server_id = p_server
          and active.user_id = sm.user_id
          and active.seen_at >= now() - interval '45 seconds'
      )
    returning sm.user_id
  )
  select count(*) into removed_count from removed;

  return removed_count;
end;
$function$;

create or replace function public.cleanup_stale_temporary_memberships(p_server uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return private.aal2_impl__cleanup_stale_temporary_memberships(p_server);
end;
$function$;

revoke all on function private.aal2_impl__cleanup_stale_temporary_memberships(uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__cleanup_stale_temporary_memberships(uuid) to service_role;
revoke all on function public.cleanup_stale_temporary_memberships(uuid) from public, anon;
grant execute on function public.cleanup_stale_temporary_memberships(uuid) to authenticated;
