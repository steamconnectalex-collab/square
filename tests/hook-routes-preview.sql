begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
 c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); v uuid:=gen_random_uuid();
 r jsonb; h uuid; k text;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
 insert into public.channels(id,server_id,name,kind) values(c,s,'Geral','text'),(d,s,'Outro','text'),(v,s,'Sala','voice');
 r:=public.server_hooks_admin(s,'create',null,'Agenda');
 h:=(r->>'id')::uuid;k:=r->>'secret';
 perform public.receive_server_hook(k,'privado');
 begin
  perform public.configure_server_hook(s,h,v,'Agenda','📅');
  raise exception 'voice';
 exception when others then if sqlerrm<>'invalid_permission_scope' then raise; end if; end;
 perform public.configure_server_hook(s,h,c,'Agenda','📅');
 update private.server_hooks set last_at=null where id=h;
 perform public.receive_server_hook(k,'publicado');
 perform set_config('request.jwt.claim.sub',b::text,true);
 r:=public.channel_hook_events(c);
 if jsonb_array_length(r)<>1 or r#>>'{0,body}' is distinct from 'publicado' then raise exception 'history'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.set_channel_permission_override(s,'channel',c,'member',b,'{}','{view_channel}');
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
  perform public.channel_hook_events(c);
  raise exception 'access';
 exception when others then if sqlerrm<>'invalid_permission_scope' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.configure_server_hook(s,h,d,'Eventos','🔔');
 if public.channel_hook_events(c)<>'[]' or public.channel_hook_events(d)<>'[]' then raise exception 'reroute'; end if;
end $test$;
rollback;
