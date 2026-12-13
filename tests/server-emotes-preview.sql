begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
 data jsonb:='{"kind":"emoji","name":"festa","mime":"image/gif","data":"R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="}';
 e jsonb;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste de emojis',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner');
 set local role authenticated;
 begin
  perform public.manage_server_emote(s,'add',data||'{"mime":"image/png"}');
  raise exception 'mismatched mime';
 exception when others then if sqlerrm<>'invalid_emote' then raise; end if; end;
 begin
  perform public.manage_server_emote(s,'add',data||jsonb_build_object('data',repeat('A',174768)));
  raise exception 'oversized';
 exception when others then if sqlerrm<>'invalid_emote' then raise; end if; end;
 perform public.manage_server_emote(s,'add',data);
 begin
  perform public.manage_server_emote(s,'add',data);
  raise exception 'duplicate';
 exception when unique_violation then null; end;
 e:=public.list_server_emotes(s)->0;
 if e->>'data' is distinct from data->>'data' then raise exception 'gif'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
  perform public.list_server_emotes(s);
  raise exception 'isolation';
 exception when others then if sqlerrm<>'not_server_member' then raise; end if; end;
 reset role;
 insert into public.server_members(server_id,user_id,role) values(s,b,'member');
 begin
  perform public.manage_server_emote(s,'delete',e);
  raise exception 'unauthorized';
 exception when others then if sqlerrm<>'missing_permission:manage_server' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.manage_server_emote(s,'delete',e);
 if jsonb_array_length(public.list_server_emotes(s))<>0 or
 (select count(*) from public.server_audit_logs where server_id=s and details?'emote' and not details?'data')<>2 then raise exception 'audit'; end if;
 for i in 1..10 loop
  perform public.manage_server_emote(s,'add',data||jsonb_build_object('kind','sticker','name','teste'||i));
 end loop;
 begin
  perform public.manage_server_emote(s,'add',data||'{"kind":"sticker"}');
  raise exception 'limit';
 exception when others then if sqlerrm<>'emote_limit' then raise; end if; end;
end $test$;
rollback;
