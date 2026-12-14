create table private.server_verification (
  server_id uuid primary key references public.servers(id) on delete cascade,
  level integer not null check(level between 1 and 3),
  applies_from timestamptz not null default now()
);
alter table private.server_verification enable row level security;
revoke all on private.server_verification from public,anon,authenticated;

-- Only the signed-in member's unmet requirements are exposed by the public RPC.
create function private.verification_state(s uuid,u uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('level',level,'email',email,'account',account,'membership',membership,
    'pending',email or account or membership)
  from (
    select v.level,
      required and a.email_confirmed_at is null as email,
      required and v.level>=2 and (a.created_at is null or a.created_at > now()-interval '5 minutes') as account,
      required and v.level>=3 and m.joined_at > now()-interval '10 minutes' as membership
    from private.server_verification v
    join public.server_members m on m.server_id=v.server_id and m.user_id=u
    join public.servers srv on srv.id=v.server_id
    left join auth.users a on a.id=m.user_id
    cross join lateral (select srv.owner_id<>u and m.joined_at>=v.applies_from as required) flags
    where v.server_id=s
  ) state
$$;
revoke all on function private.verification_state(uuid,uuid) from public,anon,authenticated;

create function public.my_server_verification() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(v.server_id,private.verification_state(v.server_id,m.user_id)),'{}'::jsonb)
  from private.server_verification v join public.server_members m on m.server_id=v.server_id
  where m.user_id=(select auth.uid())
$$;

create function public.set_server_verification(p_server uuid,p_level integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
begin
  perform private.assert_aal2();
  if uid is null or public.has_server_permission(p_server,'manage_server') is not true
    or private.rules_pending(p_server,uid)
    or (private.verification_state(p_server,uid)->>'pending')::boolean is true
  then raise exception 'missing_permission:manage_server'; end if;
  if p_level is null or p_level not between 0 and 3 then raise exception 'invalid_permission_scope'; end if;
  perform 1 from public.servers where id=p_server for update;
  if p_level=0 then
    delete from private.server_verification where server_id=p_server;
  else
    insert into private.server_verification(server_id,level) values(p_server,p_level)
    on conflict(server_id) do update set level=excluded.level
      where private.server_verification.level<>excluded.level;
  end if;
  if found then
    insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
      values(p_server,uid,'server.updated',p_server,'Verificação',jsonb_build_object('verification',p_level));
  end if;
  return public.my_server_verification();
end;
$$;
revoke all on function public.my_server_verification(),public.set_server_verification(uuid,integer) from public,anon;
grant execute on function public.my_server_verification(),public.set_server_verification(uuid,integer) to authenticated;

create or replace function private.has_channel_permission(
  p_channel uuid,
  p_permission text,
  p_user uuid
) returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_server uuid;
  v_kind text;
  v_category uuid;
  v_allowed boolean := false;
begin
  if p_user is null or p_permission not in ('view_channel','send_messages','connect','speak') then
    return false;
  end if;

  select c.server_id, c.kind, c.category_id
    into v_server, v_kind, v_category
  from public.channels c where c.id = p_channel;
  if not found or v_server is null then return false; end if;

  if exists (select 1 from public.servers s where s.id = v_server and s.owner_id = p_user) then
    return true;
  end if;
  if not exists (
    select 1 from public.server_members m
    where m.server_id = v_server and m.user_id = p_user
  ) then return false; end if;

  if p_permission <> 'view_channel' and private.rules_pending(v_server,p_user) then return false; end if;
  if p_permission <> 'view_channel' and (private.verification_state(v_server,p_user)->>'pending')::boolean then return false; end if;
  if p_permission in ('send_messages','speak') and private.muted_until(v_server,p_user)>now() then return false; end if;
  if public.has_server_permission(v_server, 'administrator') then return true; end if;
  if p_permission = 'view_channel' and public.has_server_permission(v_server, 'manage_channels') then
    return true;
  end if;

  v_allowed := case p_permission
    when 'view_channel' then true
    when 'send_messages' then v_kind = 'text'
    when 'connect' then v_kind = 'voice'
    when 'speak' then v_kind = 'voice'
    else false
  end;

  if v_category is not null then
    v_allowed := private.apply_channel_permission_scope(
      v_server, 'category', v_category, p_user, p_permission, v_allowed
    );
  end if;
  v_allowed := private.apply_channel_permission_scope(
    v_server, 'channel', p_channel, p_user, p_permission, v_allowed
  );
  return v_allowed;
end;
$fn$;
