begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
 c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
 u uuid; bot jsonb; cfg jsonb;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
 insert into public.channels(id,server_id,name,kind) values(c,s,'Geral','text'),(d,s,'Outro','text'),(v,s,'Sala','voice');
 cfg:=jsonb_build_object('channel',c,'name','Guia','command','!regras','reply','Respeito');
 begin
 perform public.command_bots_admin(s,'create',cfg||jsonb_build_object('channel',v));
 raise exception 'voice';
 exception when others then if sqlerrm<>'invalid_permission_scope' then raise; end if; end;
 bot:=public.command_bots_admin(s,'create',cfg)->0;
 insert into public.messages(channel_id,author_id,content) values(c,a,'!regras');
 if public.channel_chat_hooks(c)<>'[]' then raise exception 'disabled'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
 perform public.command_bots_admin(s,'enable',bot);
 raise exception 'unauthorized';
 exception when others then if sqlerrm<>'missing_permission:manage_server' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.server_roles(id,server_id,name,position,permissions,created_by) values(r,s,'Gestor',5,array['manage_server'],a);
 perform public.assign_server_role(s,b,r,true);
 perform set_config('request.jwt.claim.sub',b::text,true);
 set local role authenticated;
 perform public.command_bots_admin(s,'enable',bot);
 reset role;
 perform set_config('request.jwt.claim.sub',a::text,true);
 for i in 1..4 loop
  u:=gen_random_uuid();
  insert into auth.users(id) values(u);
  insert into public.server_members(server_id,user_id,role) values(s,u,'member');
  perform set_config('request.jwt.claim.sub',u::text,true);
  insert into public.messages(channel_id,author_id,content) values(case when i=1 then d else c end,u,case when i=2 then '!outro' else '!regras' end);
 end loop;
 perform set_config('request.jwt.claim.sub',a::text,true);
 if public.channel_chat_hooks(d)<>'[]' or jsonb_array_length(public.channel_chat_hooks(c)#>'{0,events}') is distinct from 1
 or public.channel_chat_hooks(c)#>>'{0,events,0,body}' is distinct from 'Respeito' then raise exception 'reply'; end if;
 perform public.assign_server_role(s,b,r,false);
 update private.server_command_bots set last_at=null where server_id=s;
 perform set_config('request.jwt.claim.sub',b::text,true);
 insert into public.messages(channel_id,author_id,content) values(c,b,'!regras');
 perform set_config('request.jwt.claim.sub',a::text,true);
 if jsonb_array_length(public.channel_chat_hooks(c)#>'{0,events}')<>1 then raise exception 'revoked'; end if;
 perform public.command_bots_admin(s,'pause',bot);
 perform public.command_bots_admin(s,'edit',bot||jsonb_build_object('channel',d));
 if public.channel_chat_hooks(c)<>'[]' or public.channel_chat_hooks(d)<>'[]' then raise exception 'history'; end if;
 perform public.command_bots_admin(s,'delete',bot);
 if (select count(*) from public.server_audit_logs where server_id=s and details?'bot')<>5 then raise exception 'audit'; end if;
end $test$;
rollback;
