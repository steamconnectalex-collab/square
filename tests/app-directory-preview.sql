begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
 c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
 op text; bot jsonb;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
 insert into public.channels(id,server_id,name,kind) values(c,s,'Geral','text'),(d,s,'Outro','text'),(v,s,'Sala','voice');
 perform set_config('request.jwt.claim.sub',b::text,true);
 foreach op in array array['list','install'] loop
  begin
   perform public.server_app_directory(s,op,'team',c,'Vamos jogar');
   raise exception 'member allowed';
  exception when others then if sqlerrm<>'missing_permission:manage_server' then raise; end if; end;
 end loop;
 perform set_config('request.jwt.claim.sub',a::text,true);
 begin
  perform public.server_app_directory(s,'install','team',v,'Vamos jogar');
  raise exception 'voice allowed';
 exception when others then if sqlerrm<>'invalid_permission_scope' then raise; end if; end;
 perform public.command_bots_admin(s,'create',jsonb_build_object(
  'channel',d,'name','Teste','command','!grupo','reply','Existente'));
 begin
  perform public.server_app_directory(s,'install','team',d,'Teste');
  raise exception 'command collision';
 exception when others then if sqlerrm<>'app_command_taken' then raise; end if; end;
 bot:=public.server_app_directory(s,'install','team',c,'Vamos jogar')->'team';
 if bot->>'enabled' is distinct from 'true' then raise exception 'disabled'; end if;
 begin
  perform public.server_app_directory(s,'install','team',d,'Teste');
  raise exception 'duplicate allowed';
 exception when others then if sqlerrm<>'app_already_installed' then raise; end if; end;
 insert into public.messages(channel_id,author_id,content) values(c,a,'!grupo');
 if public.channel_chat_hooks(c)#>>'{0,events,0,body}' is distinct from 'Vamos jogar' then raise exception 'reply'; end if;
 begin
  perform public.server_app_directory(s,'remove','team',null,null,r);
  raise exception 'stale removal';
 exception when others then if sqlerrm<>'app_not_installed' then raise; end if; end;
 if public.server_app_directory(s,'remove','team',null,null,(bot->>'id')::uuid) is distinct from '{}'::jsonb then raise exception 'remove'; end if;
 foreach op in array array['welcome','help','agenda'] loop
  bot:=public.server_app_directory(s,'install',op,c,'Teste')->op;
  if bot->>'enabled' is distinct from 'true' then raise exception 'disabled %',op; end if;
  perform public.server_app_directory(s,'remove',op,null,null,(bot->>'id')::uuid);
 end loop;
 if (select count(distinct details->>'directory') from public.server_audit_logs where server_id=s)<>2 then raise exception 'audit'; end if;
end;
$test$;
rollback;
