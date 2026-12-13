create or replace function private.capture_server_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_new jsonb := '{}'::jsonb;
  v_old jsonb := '{}'::jsonb;
  v_server_id uuid;
  v_target_id uuid;
  v_action text;
  v_target_label text := '';
  v_details jsonb := '{}'::jsonb;
  v_role_id uuid;
  v_diff jsonb;
  v_changed jsonb := '[]'::jsonb;
begin
  if tg_op <> 'DELETE' then v_new := pg_catalog.to_jsonb(new); end if;
  if tg_op <> 'INSERT' then v_old := pg_catalog.to_jsonb(old); end if;

  -- Cascaded deletes are represented by the parent action, not repeated as separate events.
  if pg_catalog.pg_trigger_depth() > 1 and tg_op = 'DELETE' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_table_name = 'servers' then
    v_server_id := coalesce(v_new->>'id', v_old->>'id')::uuid;
    v_target_id := v_server_id;
    v_target_label := coalesce(v_new->>'name', v_old->>'name', 'Servidor');
    if tg_op = 'INSERT' then
      v_action := 'server.created';
    elsif tg_op = 'UPDATE' then
      select coalesce(pg_catalog.jsonb_agg(to_jsonb(k)), '[]'::jsonb)
        into v_changed
      from pg_catalog.unnest(array['name','description','is_public','icon_path','banner_path','accent_color','gradient_start','gradient_end','tags','games']) k
      where v_old->k is distinct from v_new->k;
      if v_changed = '[]'::jsonb then return new; end if;
      v_action := 'server.updated';
      v_details := pg_catalog.jsonb_build_object('changed_fields', v_changed);
    elsif tg_op = 'DELETE' then
      v_action := 'server.deleted';
    else
      return old;
    end if;

  elsif tg_table_name in ('channels','server_categories','server_roles','server_events') then
    v_server_id := coalesce(v_new->>'server_id', v_old->>'server_id')::uuid;
    v_target_id := coalesce(v_new->>'id', v_old->>'id')::uuid;
    if tg_table_name = 'channels' then
      v_target_label := coalesce(v_new->>'name', v_old->>'name', 'Canal');
      v_details := pg_catalog.jsonb_build_object('kind', coalesce(v_new->'kind', v_old->'kind'),
        'category_id', coalesce(v_new->'category_id', v_old->'category_id'));
      v_action := case tg_op when 'INSERT' then 'channel.created' when 'UPDATE' then 'channel.updated' else 'channel.deleted' end;
    elsif tg_table_name = 'server_categories' then
      v_target_label := coalesce(v_new->>'name', v_old->>'name', 'Categoria');
      v_action := case tg_op when 'INSERT' then 'category.created' when 'UPDATE' then 'category.updated' else 'category.deleted' end;
    elsif tg_table_name = 'server_roles' then
      v_target_label := coalesce(v_new->>'name', v_old->>'name', 'Cargo');
      v_details := pg_catalog.jsonb_build_object(
        'permissions', coalesce(v_new->'permissions', v_old->'permissions', '[]'::jsonb),
        'style', coalesce(v_new->'style', v_old->'style'),
        'color', coalesce(v_new->'color', v_old->'color'),
        'icon', coalesce(v_new->'icon', v_old->'icon')
      );
      v_action := case tg_op when 'INSERT' then 'role.created' when 'UPDATE' then 'role.updated' else 'role.deleted' end;
    else
      v_target_label := coalesce(v_new->>'title', v_old->>'title', 'Evento');
      v_details := pg_catalog.jsonb_build_object('starts_at', coalesce(v_new->'starts_at', v_old->'starts_at'),
        'place', coalesce(v_new->'place', v_old->'place'));
      v_action := case tg_op when 'INSERT' then 'event.created' when 'UPDATE' then 'event.updated' else 'event.deleted' end;
    end if;

  elsif tg_table_name = 'server_member_roles' then
    v_server_id := coalesce(v_new->>'server_id', v_old->>'server_id')::uuid;
    v_target_id := coalesce(v_new->>'user_id', v_old->>'user_id')::uuid;
    v_role_id := coalesce(v_new->>'role_id', v_old->>'role_id')::uuid;
    select r.name into v_target_label
      from public.server_roles r
      where r.server_id = v_server_id and r.id = v_role_id;
    v_target_label := coalesce(v_target_label, 'Cargo');
    v_details := pg_catalog.jsonb_build_object('role_id', v_role_id, 'role_name', v_target_label);
    v_action := case tg_op when 'INSERT' then 'member.role_assigned' else 'member.role_removed' end;

  elsif tg_table_name = 'server_members' then
    v_server_id := coalesce(v_new->>'server_id', v_old->>'server_id')::uuid;
    v_target_id := coalesce(v_new->>'user_id', v_old->>'user_id')::uuid;
    v_target_label := 'Membro';
    if tg_op = 'INSERT' then
      v_action := 'member.joined';
      v_details := pg_catalog.jsonb_build_object('temporary', coalesce(v_new->'temporary_membership','false'::jsonb));
    elsif tg_op = 'DELETE' then
      -- A ban row is inserted before the corresponding membership is deleted.
      if exists (select 1 from public.server_bans b where b.server_id = v_server_id and b.user_id = v_target_id) then
        return old;
      end if;
      v_action := 'member.removed';
    else
      return new;
    end if;

  elsif tg_table_name = 'server_bans' then
    v_server_id := coalesce(v_new->>'server_id', v_old->>'server_id')::uuid;
    v_target_id := coalesce(v_new->>'user_id', v_old->>'user_id')::uuid;
    v_target_label := 'Membro';
    v_action := case tg_op when 'INSERT' then 'member.banned' else 'member.unbanned' end;

  elsif tg_table_name = 'server_invites' then
    v_server_id := coalesce(v_new->>'server_id', v_old->>'server_id')::uuid;
    v_target_label := case when tg_op = 'INSERT' then 'Convite criado' else 'Convite revogado' end;
    v_action := case tg_op when 'INSERT' then 'invite.created' else 'invite.revoked' end;
    -- Never persist invite codes or other bearer secrets in the audit trail.
    v_details := pg_catalog.jsonb_build_object(
      'expires_at', coalesce(v_new->'expires_at', v_old->'expires_at'),
      'max_uses', coalesce(v_new->'max_uses', v_old->'max_uses'),
      'temporary_membership', coalesce(v_new->'temporary_membership', v_old->'temporary_membership'),
      'voice_channel_id', coalesce(v_new->'voice_channel_id', v_old->'voice_channel_id')
    );

  elsif tg_table_name = 'server_permission_overrides' then
    v_server_id := coalesce(v_new->>'server_id', v_old->>'server_id')::uuid;
    v_target_id := coalesce(v_new->>'scope_id', v_old->>'scope_id')::uuid;
    v_target_label := 'Regras de permissão';
    v_action := 'permissions.updated';
    v_details := pg_catalog.jsonb_build_object(
      'scope_type', coalesce(v_new->'scope_type', v_old->'scope_type'),
      'target_type', coalesce(v_new->'target_type', v_old->'target_type'),
      'allow_permissions', coalesce(v_new->'allow_permissions', v_old->'allow_permissions', '[]'::jsonb),
      'deny_permissions', coalesce(v_new->'deny_permissions', v_old->'deny_permissions', '[]'::jsonb)
    );
  else
    return new;
  end if;

  if v_server_id is null or v_action is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  -- Never snapshot the whole record. Exclude free-form descriptions, URLs and invite secrets.
  if tg_op='UPDATE' and tg_table_name in ('servers','channels','server_categories','server_roles','server_events','server_permission_overrides') then
    select jsonb_object_agg(k,jsonb_build_array(v_old->k,v_new->k))
      into v_diff
      from unnest(case tg_table_name
        when 'servers' then array['name','is_public','accent_color','gradient_start','gradient_end']
        when 'channels' then array['name','position','category_id','slow_seconds','voice_limit']
        when 'server_categories' then array['name','position']
        when 'server_roles' then array['name','position','permissions','color','style','gradient_start','gradient_end']
        when 'server_events' then array['title','starts_at']
        when 'server_permission_overrides' then array['allow_permissions','deny_permissions']
      end) as keys(k)
      where v_old->k is distinct from v_new->k;
    if v_diff is not null then
      v_details := v_details || jsonb_build_object('changes',v_diff);
    elsif tg_table_name='server_roles' and (v_old-'updated_at')=(v_new-'updated_at') then
      return new;
    end if;
  end if;

  insert into public.server_audit_logs
    (server_id, actor_id, action, target_id, target_label, details)
  values
    (v_server_id, (select auth.uid()), v_action, v_target_id, v_target_label, coalesce(v_details, '{}'::jsonb));

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$fn$;

revoke all on function private.capture_server_audit_log() from public, anon, authenticated;

-- Replace the previous signature atomically. Existing callers can omit the new arguments.
drop function public.list_server_audit_log(uuid,text,text,timestamptz,uuid,integer);
create index if not exists server_audit_actor_cursor_idx
  on public.server_audit_logs(server_id,actor_id,created_at desc,id desc);

create or replace function public.list_server_audit_log(
  p_server uuid,
  p_action text default null,
  p_query text default null,
  p_before timestamptz default null,
  p_before_id uuid default null,
  p_limit integer default 50,
  p_actor uuid default null,
  p_from timestamptz default null,
  p_until timestamptz default null
)
returns table (
  id uuid,
  server_id uuid,
  actor_id uuid,
  actor_display_name text,
  actor_username text,
  action text,
  target_id uuid,
  target_label text,
  target_display_name text,
  details jsonb,
  created_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = ''
as $fn$
declare
  v_query text := pg_catalog.btrim(coalesce(p_query, ''));
begin
  if p_server is null then raise exception 'invalid_server'; end if;
  if not public.has_server_permission(p_server, 'view_audit_log') then
    raise exception 'missing_permission:view_audit_log';
  end if;
  if p_action is not null and p_action not in ('server','channel','category','role','member','invite','event','permissions') then
    raise exception 'invalid_audit_filter';
  end if;
  if p_before is not null and p_before_id is null then raise exception 'invalid_audit_cursor'; end if;

  if p_from>=p_until then raise exception 'invalid_audit_period'; end if;
  return query
  select l.id, l.server_id, l.actor_id,
         coalesce(nullif(pa.display_name, ''), pa.username, case when l.actor_id is null then 'Sistema' else 'Membro removido' end),
         pa.username,
         l.action,
         l.target_id,
         l.target_label,
         coalesce(nullif(pt.display_name, ''), pt.username),
         l.details,
         l.created_at
  from public.server_audit_logs l
  left join public.profiles pa on pa.id = l.actor_id
  left join public.profiles pt on pt.id = l.target_id
  where l.server_id = p_server
    and (p_actor is null or l.actor_id=p_actor)
    and (p_from is null or l.created_at>=p_from)
    and (p_until is null or l.created_at<p_until)
    and (p_action is null or pg_catalog.split_part(l.action, '.', 1) = p_action)
    and (
      v_query = ''
      or l.action ilike '%' || v_query || '%'
      or l.target_label ilike '%' || v_query || '%'
      or coalesce(pa.display_name, '') ilike '%' || v_query || '%'
      or coalesce(pa.username, '') ilike '%' || v_query || '%'
      or coalesce(pt.display_name, '') ilike '%' || v_query || '%'
      or coalesce(pt.username, '') ilike '%' || v_query || '%'
    )
    and (p_before is null or (l.created_at, l.id) < (p_before, p_before_id))
  order by l.created_at desc, l.id desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
end;
$fn$;

revoke all on function public.list_server_audit_log(uuid,text,text,timestamptz,uuid,integer,uuid,timestamptz,timestamptz) from public, anon;
grant execute on function public.list_server_audit_log(uuid,text,text,timestamptz,uuid,integer,uuid,timestamptz,timestamptz) to authenticated;
