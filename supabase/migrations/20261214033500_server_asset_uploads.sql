-- Preserve the manager and folder policies. Require a second factor only for enrolled accounts.
create function private.server_asset_session_ok() returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and (
    coalesce(auth.jwt()->>'aal','aal1')='aal2'
    or not exists(select from auth.mfa_factors where user_id=auth.uid() and status='verified')
  )
$$;
revoke all on function private.server_asset_session_ok() from public,anon;
grant execute on function private.server_asset_session_ok() to authenticated;
alter policy server_assets_insert_aal2 on storage.objects
  with check (bucket_id<>'server-assets' or (select private.server_asset_session_ok()));
alter policy server_assets_delete_aal2 on storage.objects
  using (bucket_id<>'server-assets' or (select private.server_asset_session_ok()));

-- Storage needs SELECT to locate a file for removal.
create policy server_assets_select_manager on storage.objects for select to authenticated
  using (case when bucket_id='server-assets' and split_part(name,'/',1) ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then (select private.server_asset_session_ok()) and private.can_manage_server_asset(split_part(name,'/',1)::uuid)
    else false end);

create function public.set_initial_server_icon(p_server uuid,p_path text) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform private.assert_aal2();
  if private.server_asset_session_ok() is not true or not exists (
    select from public.servers where id=p_server and owner_id=auth.uid()
  ) then raise exception 'missing_permission:manage_server'; end if;
  if not exists (select from storage.objects where bucket_id='server-assets' and name=p_path
    and split_part(name,'/',1)=p_server::text and split_part(name,'/',2)=auth.uid()::text)
    then raise exception 'invalid_server_icon_path'; end if;
  update public.servers set icon_path=p_path,updated_at=now()
    where id=p_server and owner_id=auth.uid() and (icon_path is null or icon_path=p_path);
  if not found then raise exception 'invalid_server_icon_path'; end if;
end;
$$;
revoke all on function public.set_initial_server_icon(uuid,text) from public,anon;
grant execute on function public.set_initial_server_icon(uuid,text) to authenticated;
