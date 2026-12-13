alter table public.server_members add column nickname text
  check (char_length(nickname) between 1 and 32 and nickname !~ '[[:cntrl:]]');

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
,'member.warn','member.mute','member.unmute','member.nickname'));

create function public.set_member_nickname(p_server uuid, p_user uuid, p_name text)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  owner_id_value uuid;
  new_name text := nullif(btrim(p_name),'');
begin
  if actor is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  select owner_id into owner_id_value from public.servers where id=p_server for update;
  if not found or not public.has_server_permission(p_server,'manage_server') then
    raise exception 'missing_permission:manage_server';
  end if;
  if p_user in (actor,owner_id_value) or (actor <> owner_id_value and
      private.server_role_position(p_server,actor)<=private.server_role_position(p_server,p_user))
    then raise exception 'role_hierarchy_violation'; end if;
  perform 1 from public.server_members where server_id=p_server and user_id=p_user for update;
  if not found then raise exception 'not_server_member'; end if;
  update public.server_members set nickname=new_name
    where server_id=p_server and user_id=p_user and nickname is distinct from new_name;
  if found then
    insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
      values(p_server,actor,'member.nickname',p_user,'Membro',jsonb_build_object('removed',new_name is null));
  end if;
end $$;

-- A single transaction delegates every authorization and audit decision to the existing RPC.
create function public.assign_server_role_batch(p_server uuid,p_users uuid[],p_role uuid,p_assign boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare target uuid;
begin
  if p_assign is null or coalesce(cardinality(p_users),0) not between 1 and 50
     or cardinality(p_users) <> (select count(distinct id) from unnest(p_users) as t(id))
    then raise exception 'invalid_member_selection'; end if;
  for target in select id from unnest(p_users) as t(id) order by id loop
    perform public.assign_server_role(p_server,target,p_role,p_assign);
  end loop;
end $$;
revoke all on function public.set_member_nickname(uuid,uuid,text),
  public.assign_server_role_batch(uuid,uuid[],uuid,boolean) from public,anon;
grant execute on function public.set_member_nickname(uuid,uuid,text),
  public.assign_server_role_batch(uuid,uuid[],uuid,boolean) to authenticated;
