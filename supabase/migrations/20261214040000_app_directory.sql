alter table private.server_command_bots add column app_key text;
create unique index server_app_installation on private.server_command_bots(server_id,app_key) where app_key is not null;

create function public.server_app_directory(p_server uuid,p_action text default 'list',p_key text default null,
  p_channel uuid default null,p_reply text default null,p_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  app_name text;
  cmd text;
  bot_id uuid;
begin
  perform private.assert_aal2();
  if auth.uid() is null or public.has_server_permission(p_server,'manage_server') is not true then
    raise exception 'missing_permission:manage_server';
  end if;
  if p_action is distinct from 'list' then
    perform pg_advisory_xact_lock(hashtextextended('bots:'||p_server::text,0));
    select a.name,a.command into app_name,cmd from (values
      ('welcome','Guia da comunidade','!guia'),
      ('help','Central de ajuda','!ajuda'),
      ('agenda','Agenda do servidor','!agenda'),
      ('team','Encontro de jogadores','!grupo')
    ) as a(key,name,command) where a.key=p_key;
    if not found then raise exception 'invalid_action'; end if;
    select id into bot_id from private.server_command_bots where server_id=p_server and app_key=p_key;
    if p_action='install' then
      if bot_id is not null then raise exception 'app_already_installed'; end if;
      if nullif(btrim(p_reply),'') is null or char_length(p_reply)>500 then raise exception 'invalid_app_reply'; end if;
      if exists(select from private.server_command_bots where server_id=p_server and channel_id=p_channel and command=cmd)
        then raise exception 'app_command_taken'; end if;
      perform public.command_bots_admin(p_server,'create',jsonb_build_object(
        'channel',p_channel,'name',app_name,'command',cmd,'reply',p_reply));
      update private.server_command_bots set app_key=p_key
        where server_id=p_server and channel_id=p_channel and command=cmd returning id into strict bot_id;
      perform public.command_bots_admin(p_server,'enable',jsonb_build_object('id',bot_id));
    elsif p_action='remove' then
      if bot_id is null or bot_id is distinct from p_id then raise exception 'app_not_installed'; end if;
      perform public.command_bots_admin(p_server,'delete',jsonb_build_object('id',bot_id));
    else raise exception 'invalid_action'; end if;
    insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
      values(p_server,auth.uid(),'server.updated',bot_id,app_name,jsonb_build_object('directory',p_action,'app',app_name));
  end if;
  return (select coalesce(jsonb_object_agg(app_key,jsonb_build_object(
    'id',id,'channel',channel_id,'command',command,'reply',reply,'name',name,
    'enabled',enabled and channel_id is not null and manager is not null)),'{}'::jsonb)
    from private.server_command_bots where server_id=p_server and app_key is not null);
end;
$$;
revoke all on function public.server_app_directory(uuid,text,text,uuid,text,uuid) from public,anon;
grant execute on function public.server_app_directory(uuid,text,text,uuid,text,uuid) to authenticated;
