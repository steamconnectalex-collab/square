begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
 g uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); d uuid; t uuid;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste de canais',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
 insert into public.server_categories(id,name,server_id) values(g,'Grupo',s);
 insert into public.channels(id,server_id,name,kind,category_id,position,slow_seconds,voice_limit)
 values(c,s,'Sala','text',g,3,30,10),(v,s,'Voz','voice',g,5,0,6);
 perform public.set_channel_permission_override(s,'category',g,'everyone',null,'{}','{view_channel}');
 perform public.set_channel_permission_override(s,'channel',c,'member',b,'{view_channel}','{send_messages}');
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
  perform public.duplicate_category_channels(s,g,'Negado',array[c,v]);
  raise exception 'unauthorized';
 exception when others then if sqlerrm<>'missing_permission:manage_channels' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin
  perform public.duplicate_category_channels(s,g,'Incompleto',array[c]);
  raise exception 'stale';
 exception when others then if sqlerrm<>'category_channels_changed' then raise; end if; end;
 if (select count(*) from public.server_categories where server_id=s)<>1 then raise exception 'partial copy'; end if;
 if has_function_privilege('anon','public.duplicate_category_channels(uuid,uuid,text,uuid[])','execute')
   then raise exception 'anon grant'; end if;
 d:=public.manage_channel_settings(s,'category',g,'duplicate','{"name":"Só categoria"}');
 if exists(select from public.channels where category_id=d)
   or not exists(select from public.server_permission_overrides where scope_id=d and 'view_channel'=any(deny_permissions))
   then raise exception 'empty category'; end if;
 set local role authenticated;
 d:=public.duplicate_category_channels(s,g,'Grupo novo',array[v,c]);
 reset role;
 select id into strict t from public.channels where category_id=d and kind='text' and position=3 and slow_seconds=30;
 if (select count(*) from public.server_audit_logs where server_id=s and actor_id=a and
   ((action='category.created' and target_id=d) or (action='channel.created' and target_id in (select id from public.channels where category_id=d))))<>3
   then raise exception 'audit'; end if;
 if not exists(select from public.channels where category_id=d and kind='voice' and voice_limit=6 and position=5 and id<>v)
  or not exists(select from public.server_permission_overrides where scope_id=d and 'view_channel'=any(deny_permissions))
  or not exists(select from public.server_permission_overrides where scope_id=t and target_id=b and 'send_messages'=any(deny_permissions))
  then raise exception 'settings'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if not private.has_channel_permission(t,'view_channel',b) or private.has_channel_permission(t,'send_messages',b)
   then raise exception 'access'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.manage_channel_settings(s,'channel',t,'sync','{}');
 perform set_config('request.jwt.claim.sub',b::text,true);
 if private.has_channel_permission(t,'view_channel',b) or not private.has_channel_permission(c,'view_channel',b)
   then raise exception 'sync isolation'; end if;
end $test$;
rollback;
