alter table public.server_roles
  drop constraint if exists server_roles_permissions_check,
  add constraint server_roles_permissions_check
  check (
    cardinality(permissions) <= 10
    and permissions <@ array[
      'manage_roles','manage_channels','manage_invites','kick_members','moderate_members',
      'ban_members','manage_events','manage_server','view_audit_log',
      'administrator'
    ]::text[]
  );
create or replace function private.server_user_permissions(p_server uuid, p_user uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $fn$
  select case
    when exists (select 1 from public.servers s where s.id = p_server and s.owner_id = p_user)
      then array[
        'manage_roles','manage_channels','manage_invites','kick_members','moderate_members',
        'ban_members','manage_events','manage_server','view_audit_log',
        'administrator'
      ]::text[]
    when exists (
      select 1
      from public.server_roles r
      where r.server_id = p_server
        and 'administrator' = any(r.permissions)
        and (
          r.is_default
          or exists (
            select 1 from public.server_member_roles mr
            where mr.server_id = p_server and mr.user_id = p_user and mr.role_id = r.id
          )
        )
    ) then array[
      'manage_roles','manage_channels','manage_invites','kick_members','moderate_members',
      'ban_members','manage_events','manage_server','view_audit_log',
      'administrator'
    ]::text[]
    else coalesce((
      select array_agg(distinct permission)
      from (
        select unnest(r.permissions) as permission
        from public.server_roles r
        where r.server_id = p_server
          and (
            r.is_default
            or exists (
              select 1 from public.server_member_roles mr
              where mr.server_id = p_server and mr.user_id = p_user and mr.role_id = r.id
            )
          )
      ) q
    ), '{}'::text[])
  end;
$fn$;
create or replace function public.create_server_role(
  p_server uuid,
  p_name text,
  p_color text,
  p_permissions text[]
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  nm text := btrim(coalesce(p_name, ''));
  clr text := coalesce(p_color, '#99AAB5');
  perms text[] := coalesce(p_permissions, '{}'::text[]);
  actor_position integer;
  new_position integer;
  role_id uuid;
  is_owner boolean;
  allowed text[] := array[
    'manage_roles','manage_channels','manage_invites','kick_members','moderate_members',
    'ban_members','manage_events','manage_server','view_audit_log'
  ]::text[];
  actor_permissions text[];
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_roles') then
    raise exception 'missing_permission:manage_roles';
  end if;
  if char_length(nm) < 1 or char_length(nm) > 32 or lower(nm) = '@everyone' then
    raise exception 'invalid_role_name';
  end if;
  if clr !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'invalid_role_color'; end if;
  if cardinality(perms) > 9 or array_position(perms, null) is not null or not (perms <@ allowed) then
    raise exception 'invalid_role_permissions';
  end if;

  select s.owner_id = uid into is_owner from public.servers s where s.id = p_server;
  if not coalesce(is_owner, false) then
    actor_position := private.server_role_position(p_server, uid);
    actor_permissions := private.server_user_permissions(p_server, uid);
    if not (perms <@ actor_permissions) then
      raise exception 'role_permission_escalation';
    end if;
    if actor_position <= 0 then raise exception 'role_hierarchy_violation'; end if;
    new_position := greatest(actor_position - 1, 0);
  else
    select least(coalesce(max(position), 0) + 100, 999999)
      into new_position from public.server_roles where server_id = p_server and not is_default;
  end if;

  insert into public.server_roles(server_id, name, color, position, permissions, created_by)
  values (p_server, nm, clr, new_position, perms, uid)
  returning id into role_id;
  return role_id;
end;
$$;

create or replace function public.update_server_role(
  p_server uuid,
  p_role uuid,
  p_name text,
  p_color text,
  p_position integer,
  p_permissions text[]
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  nm text := btrim(coalesce(p_name, ''));
  clr text := coalesce(p_color, '#99AAB5');
  perms text[] := coalesce(p_permissions, '{}'::text[]);
  actor_position integer;
  target_position integer;
  is_owner boolean;
  actor_permissions text[];
  allowed text[] := array[
    'manage_roles','manage_channels','manage_invites','kick_members','moderate_members',
    'ban_members','manage_events','manage_server','view_audit_log'
  ]::text[];
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_roles') then
    raise exception 'missing_permission:manage_roles';
  end if;
  if char_length(nm) < 1 or char_length(nm) > 32 or lower(nm) = '@everyone' then
    raise exception 'invalid_role_name';
  end if;
  if clr !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'invalid_role_color'; end if;
  if p_position is null or p_position < 0 or p_position > 999999 then
    raise exception 'invalid_role_position';
  end if;
  if cardinality(perms) > 9 or array_position(perms, null) is not null or not (perms <@ allowed) then
    raise exception 'invalid_role_permissions';
  end if;

  select s.owner_id = uid into is_owner from public.servers s where s.id = p_server;
  select r.position into target_position
  from public.server_roles r
  where r.server_id = p_server and r.id = p_role and not r.is_default;
  if not found then raise exception 'role_not_found_or_protected'; end if;

  if not coalesce(is_owner, false) then
    actor_position := private.server_role_position(p_server, uid);
    actor_permissions := private.server_user_permissions(p_server, uid);
    if target_position >= actor_position or p_position >= actor_position then
      raise exception 'role_hierarchy_violation';
    end if;
    if exists (
      select 1
      from public.server_member_roles mr
      where mr.server_id = p_server
        and mr.role_id = p_role
        and private.server_role_position(p_server, mr.user_id) >= actor_position
    ) then
      raise exception 'role_hierarchy_violation';
    end if;
    if not (perms <@ actor_permissions) then
      raise exception 'role_permission_escalation';
    end if;
  end if;

  update public.server_roles
     set name = nm, color = clr, position = p_position,
         permissions = perms, updated_at = now()
   where server_id = p_server and id = p_role and not is_default;
  if not found then raise exception 'role_not_found_or_protected'; end if;
end;
$$;
alter table public.server_audit_logs drop constraint server_audit_logs_action_check, add constraint server_audit_logs_action_check check(action in (
    'server.created','server.updated','server.deleted',
    'channel.created','channel.updated','channel.deleted',
    'category.created','category.updated','category.deleted',
    'role.created','role.updated','role.deleted',
    'member.joined','member.removed','member.banned','member.unbanned',
    'member.role_assigned','member.role_removed',
    'invite.created','invite.revoked',
    'event.created','event.updated','event.deleted',
    'permissions.updated'
,'member.warn','member.mute','member.unmute'));
create table private.member_actions(
 id bigint generated always as identity primary key,
 server_id uuid not null references public.servers on delete cascade,
 member_id uuid not null references auth.users on delete cascade,
 actor uuid references auth.users on delete set null,
 action text not null check(action in ('warn','mute','unmute')),
 reason text not null check(length(reason) between 1 and 300),
 created_at timestamptz not null default clock_timestamp(), expires_at timestamptz
);
alter table private.member_actions enable row level security;
revoke all on private.member_actions from public,anon,authenticated;
create index member_actions_history on private.member_actions(server_id,member_id,id desc);

create function private.muted_until(s uuid,u uuid) returns timestamptz language sql stable security definer set search_path='' as $$
 select expires_at from private.member_actions where server_id=s and member_id=u and action<>'warn' order by id desc limit 1
$$;
create function private.require_moderator(s uuid,u uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.has_server_permission(s,'moderate_members'),false)
 then raise exception 'missing_permission:moderate_members'; end if;
 if auth.uid()=u or private.server_role_position(s,auth.uid())<=private.server_role_position(s,u)
 then raise exception 'role_hierarchy_violation'; end if;
 if not exists(select from public.server_members where server_id=s and user_id=u) then raise exception 'not_server_member'; end if;
end $$;
revoke all on function private.require_moderator(uuid,uuid),private.muted_until(uuid,uuid) from public,anon,authenticated;

create function public.member_moderation_history(p_server uuid,p_user uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform private.assert_aal2();
 if auth.uid() is null or not public.is_server_member(p_server) then raise exception 'not_server_member'; end if;
 if p_user is distinct from auth.uid() then perform private.require_moderator(p_server,p_user); end if;
 return jsonb_build_object('until',private.muted_until(p_server,p_user),'items',(
 select coalesce(jsonb_agg(to_jsonb(h) order by h.id desc),'[]') from
 (select id,action,reason,created_at,expires_at from private.member_actions where server_id=p_server and member_id=p_user order by id desc limit 50) h));
end $$;

create function public.moderate_server_member(p_server uuid,p_user uuid,p_action text,p_reason text,p_minutes integer)
returns void language plpgsql security definer set search_path='' as $$
declare deadline timestamptz; active boolean;
begin
 perform private.assert_aal2();
 perform private.require_moderator(p_server,p_user);
 perform 1 from public.server_members where server_id=p_server and user_id=p_user for update;
 if not found then raise exception 'not_server_member'; end if;
 active:=coalesce(private.muted_until(p_server,p_user)>now(),false);
 if p_action is null or p_action not in ('warn','mute','unmute') or coalesce(length(btrim(p_reason)),0) not between 1 and 300
 then raise exception 'invalid_moderation'; end if;
 if p_action='mute' then
  if active or p_minutes is null or p_minutes not in(5,15,60,360,1440,10080) then raise exception 'invalid_moderation'; end if;
  deadline:=clock_timestamp()+make_interval(mins=>p_minutes);
  update public.voice_members v set muted=true from public.channels c where v.channel_id=c.id and c.server_id=p_server and v.user_id=p_user;
 elsif p_action='unmute' and not active then raise exception 'invalid_moderation'; end if;
 insert into private.member_actions(server_id,member_id,actor,action,reason,expires_at)
 values(p_server,p_user,auth.uid(),p_action,btrim(p_reason),deadline);
 insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
 values(p_server,auth.uid(),'member.'||p_action,p_user,coalesce((select display_name from public.profiles where id=p_user),'Membro'),
 jsonb_strip_nulls(jsonb_build_object('expires_at',deadline)));
end $$;
revoke all on function public.member_moderation_history(uuid,uuid),public.moderate_server_member(uuid,uuid,text,text,integer) from public,anon;
grant execute on function public.member_moderation_history(uuid,uuid),public.moderate_server_member(uuid,uuid,text,text,integer) to authenticated;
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

create function public.latest_member_notice(p_server uuid) returns text language sql stable security definer set search_path='' as $$
 select id::text from private.member_actions where server_id=p_server and member_id=auth.uid()
 and public.is_server_member(p_server) order by id desc limit 1
$$;
revoke all on function public.latest_member_notice(uuid) from public,anon;
grant execute on function public.latest_member_notice(uuid) to authenticated;
