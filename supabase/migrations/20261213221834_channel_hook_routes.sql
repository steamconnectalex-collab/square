alter table private.server_hooks
 add column channel_id uuid references public.channels(id) on delete set null,
 add column bound_by uuid references auth.users(id) on delete set null,
 add column icon text not null default '🔔',
 add column route_id uuid default gen_random_uuid();

create function public.configure_server_hook(p_server uuid,p_id uuid,p_channel uuid,p_name text,p_icon text)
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
 update private.server_hooks set name=btrim(p_name),icon=p_icon,bound_by=auth.uid(),
 route_id=case when channel_id is distinct from p_channel then gen_random_uuid() else route_id end,
 channel_id=p_channel where id=p_id and server_id=p_server returning * into h;
 if not found then raise exception 'invalid_hook'; end if;
 insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
 values(p_server,auth.uid(),'server.updated',h.id,h.name,jsonb_build_object('hook','configure','channel_id',p_channel));
end $$;

create function public.channel_hook_events(p_channel uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(private.has_channel_permission(p_channel,'view_channel',auth.uid()),false)
 then raise exception 'invalid_permission_scope'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('name',h.name,'icon',h.icon,'body',e->>'body','at',e->>'at')
 order by (e->>'at')::timestamptz desc),'[]') from private.server_hooks h
 join public.channels c on c.id=h.channel_id and c.server_id=h.server_id and c.kind='text'
 cross join lateral jsonb_array_elements(h.events) e
 where h.channel_id=p_channel and e->>'route'=h.route_id::text);
end $$;
revoke all on function public.configure_server_hook(uuid,uuid,uuid,text,text),public.channel_hook_events(uuid) from public,anon;
grant execute on function public.configure_server_hook(uuid,uuid,uuid,text,text),public.channel_hook_events(uuid) to authenticated;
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
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'enabled',enabled,'events',events,'channel_id',channel_id,'icon',icon) order by name),'[]')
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

create or replace function public.receive_server_hook(p_token text,p_text text)
returns boolean language plpgsql security definer set search_path='' as $$
declare h private.server_hooks%rowtype;
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' or p_text is null or btrim(p_text)='' or char_length(p_text)>1000
 then raise exception 'invalid_delivery'; end if;
 select * into h from private.server_hooks where enabled and digest=sha256(convert_to(p_token,'UTF8')) for update;
 if not found then raise exception 'invalid_delivery'; end if;
 if h.last_at>clock_timestamp()-interval '5 seconds' then raise exception 'delivery_rate_limit'; end if;
 if h.channel_id is not null and not coalesce(
    'manage_server'=any(private.server_user_permissions(h.server_id,h.bound_by))
    and private.has_channel_permission(h.channel_id,'view_channel',h.bound_by)
    and private.has_channel_permission(h.channel_id,'send_messages',h.bound_by),false)
 then raise exception 'invalid_delivery'; end if;
 update private.server_hooks set last_at=clock_timestamp(),events=jsonb_build_array(
   jsonb_build_object('at',clock_timestamp(),'route',case when h.channel_id is not null then h.route_id end,'body',replace(p_text,p_token,'[oculto]'))) || (events-9)
 where id=h.id;
 return true;
end $$;
revoke all on function public.server_hooks_admin(uuid,text,uuid,text),public.receive_server_hook(text,text) from public,anon,authenticated;
grant execute on function public.server_hooks_admin(uuid,text,uuid,text) to authenticated;
grant execute on function public.receive_server_hook(text,text) to anon,authenticated;
