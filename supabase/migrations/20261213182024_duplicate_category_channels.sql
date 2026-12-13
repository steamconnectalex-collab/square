-- Preserve the existing empty-category operation. A full copy is atomic.
create function public.duplicate_category_channels(
  p_server uuid, p_category uuid, p_name text, p_expected uuid[]
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  dest uuid;
  child public.channels%rowtype;
  new_id uuid;
  actual uuid[];
begin
  -- Existing RPC checks AAL, permission, server ownership of the category,
  -- serializes settings operations and copies category-level permissions.
  dest := public.manage_channel_settings(p_server,'category',p_category,'duplicate',
                                         jsonb_build_object('name',p_name));
  select array_agg(id order by id) into actual from public.channels
    where server_id=p_server and category_id=p_category and kind in ('text','voice');
  if actual is null or actual is distinct from
      (select array_agg(x order by x) from unnest(p_expected) as u(x))
    then raise exception 'category_channels_changed'; end if;

  for child in select * from public.channels where server_id=p_server and category_id=p_category
    and id=any(actual) order by position,id for share
  loop
    insert into public.channels(server_id,category_id,name,kind,position,description,icon,slow_seconds,voice_limit)
      values(p_server,dest,child.name,child.kind,child.position,child.description,
             child.icon,child.slow_seconds,child.voice_limit) returning id into new_id;
    insert into public.server_permission_overrides
      (server_id,scope_type,scope_id,target_type,target_id,allow_permissions,deny_permissions,created_by)
      select p_server,'channel',new_id,target_type,target_id,allow_permissions,deny_permissions,auth.uid()
      from public.server_permission_overrides
      where server_id=p_server and scope_type='channel' and scope_id=child.id;
  end loop;
  if (select count(*) from public.channels where server_id=p_server and category_id=dest)<>cardinality(actual)
    then raise exception 'category_channels_changed'; end if;
  return dest;
end $$;
revoke all on function public.duplicate_category_channels(uuid,uuid,text,uuid[]) from public,anon;
grant execute on function public.duplicate_category_channels(uuid,uuid,text,uuid[]) to authenticated;
