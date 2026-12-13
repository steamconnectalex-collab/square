alter table private.server_hooks add column avatar_png text, add column chat_since timestamptz;
drop function public.configure_server_hook(uuid,uuid,uuid,text,text);
create function public.configure_server_hook(p_server uuid,p_id uuid,p_channel uuid,p_name text,p_icon text,p_chat boolean default false,p_avatar text default null)
returns void language plpgsql security definer set search_path='' as $$
declare h private.server_hooks%rowtype;
begin
 perform private.assert_aal2();
 if auth.uid() is null or not coalesce(public.has_server_permission(p_server,'manage_server'),false)
 then raise exception 'missing_permission:manage_server'; end if;
 if p_icon is null or p_icon not in ('🔔','🎮','📢','🤖','📅','⚙️') then raise exception 'invalid_icon'; end if;
 if p_channel is not null and not exists(select from public.channels where id=p_channel and server_id=p_server and kind='text'
   and private.has_channel_permission(id,'view_channel',auth.uid()) and private.has_channel_permission(id,'send_messages',auth.uid()))
 then raise exception 'invalid_permission_scope'; end if;
 if p_avatar is not null and p_avatar<>'' and (length(p_avatar)>32768 or p_avatar !~ '^[A-Za-z0-9+/]+=*$'
 or substring(decode(p_avatar,'base64'),1,24)<>decode('89504e470d0a1a0a0000000d494844520000004000000040','hex')) then raise exception 'invalid_avatar'; end if;
 update private.server_hooks set
 avatar_png=case when p_avatar is null then avatar_png else nullif(p_avatar,'') end,
 chat_since=case when p_chat and p_channel is not null then
   case when channel_id=p_channel then coalesce(chat_since,clock_timestamp()) else clock_timestamp() end end,
 name=btrim(p_name),icon=p_icon,bound_by=auth.uid(),
 route_id=case when channel_id is distinct from p_channel then gen_random_uuid() else route_id end,
 channel_id=p_channel where id=p_id and server_id=p_server returning * into h;
 if not found then raise exception 'invalid_hook'; end if;
 insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
 values(p_server,auth.uid(),'server.updated',h.id,h.name,jsonb_build_object('hook','configure','channel_id',p_channel,'chat',h.chat_since is not null,'avatar',h.avatar_png is not null));
end $$;

create or replace function public.server_hooks_admin(p_server uuid,p_action text,p_id uuid default null,p_name text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 secret text;
 hook private.server_hooks%rowtype;
begin
 perform private.assert_aal2();
 if auth.uid() is null or not coalesce(public.has_server_permission(p_server,'manage_server'),false)
 then raise exception 'missing_permission:manage_server'; end if;
 if p_action='list' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'enabled',enabled,'events',events,'channel_id',channel_id,'icon',icon,'avatar',avatar_png,'chat',chat_since is not null) order by name),'[]')
   from private.server_hooks where server_id=p_server);
 end if;
 perform pg_advisory_xact_lock(hashtextextended('hooks:'||p_server::text,0));
 if p_action in ('create','rotate') then
  secret:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 end if;
 if p_action='create' then
  if (select count(*) from private.server_hooks where server_id=p_server)>=10 then raise exception 'hook_limit'; end if;
  insert into private.server_hooks(server_id,name,digest) values(p_server,btrim(p_name),sha256(convert_to(secret,'UTF8'))) returning * into hook;
 elsif p_action='delete' then
  delete from private.server_hooks where id=p_id and server_id=p_server returning * into hook;
 elsif p_action in ('pause','resume','rotate') then
  update private.server_hooks set enabled=case p_action when 'pause' then false when 'resume' then true else enabled end,
   digest=coalesce(sha256(convert_to(secret,'UTF8')),digest)
   where id=p_id and server_id=p_server returning * into hook;
 else raise exception 'invalid_action'; end if;
 if hook.id is null then raise exception 'invalid_hook'; end if;
 insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
 values(p_server,auth.uid(),'server.updated',hook.id,hook.name,jsonb_build_object('hook',p_action));
 return jsonb_build_object('id',hook.id,'secret',secret);
end $$;

create function public.channel_chat_hooks(p_channel uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(private.has_channel_permission(p_channel,'view_channel',auth.uid()),false)
 then raise exception 'invalid_permission_scope'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',h.id,'name',h.name,'icon',h.icon,'avatar',h.avatar_png,'events',q.items) order by h.id),'[]')
 from private.server_hooks h join public.channels c on c.id=h.channel_id and c.server_id=h.server_id and c.kind='text'
 cross join lateral (select jsonb_agg(e-'route' order by e->>'at') items from jsonb_array_elements(h.events) e
 where e->>'route'=h.route_id::text and (e->>'at')::timestamptz>=h.chat_since) q
 where h.channel_id=p_channel and h.chat_since is not null and q.items is not null);
end $$;
revoke all on function public.configure_server_hook(uuid,uuid,uuid,text,text,boolean,text),public.channel_chat_hooks(uuid) from public,anon;
grant execute on function public.configure_server_hook(uuid,uuid,uuid,text,text,boolean,text),public.channel_chat_hooks(uuid) to authenticated;
