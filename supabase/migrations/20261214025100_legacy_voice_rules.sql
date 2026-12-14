-- Apply the same server-channel checks to older voice clients.
create or replace function public.voice_join(p_channel uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform private.assert_aal2();
  if private.has_channel_permission(p_channel,'view_channel',auth.uid()) is not true
    or private.has_channel_permission(p_channel,'connect',auth.uid()) is not true then
    raise exception 'missing_channel_permission:connect';
  end if;
  perform private.aal2_impl__voice_join(p_channel);
end;
$$;
revoke all on function public.voice_join(uuid) from public,anon;
grant execute on function public.voice_join(uuid) to authenticated;
