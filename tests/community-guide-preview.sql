begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); t uuid:=gen_random_uuid();
 c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); x uuid:=gen_random_uuid(); invalid uuid;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste',a),(t,'Outro',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member'),(t,a,'owner');
 insert into public.channels(id,server_id,name,kind) values(c,s,'Geral','text'),(d,s,'Equipe','text'),(v,s,'Sala','voice'),(x,t,'Outro','text');
 insert into public.server_permission_overrides(server_id,scope_type,scope_id,target_type,target_id,deny_permissions)
 values(s,'channel',d,'member',b,array['view_channel']);
 foreach invalid in array array[v,x,null] loop
   begin
     perform public.save_community_guide(s,c,invalid);
     raise exception 'invalid accepted';
   exception when others then if sqlerrm<>'invalid_permission_scope' then raise; end if; end;
 end loop;
 perform public.save_community_welcome(s,c,d,'Olá!',d);
 foreach invalid in array array[v,x] loop
   begin
     perform public.save_community_welcome(s,c,c,'Outra',invalid);
     raise exception 'invalid welcome channel';
   exception when others then if sqlerrm<>'invalid_permission_scope' then raise; end if; end;
 end loop;
 begin
   perform public.save_community_welcome(s,c,c,repeat('x',501),c);
   raise exception 'message too long';
 exception when others then if sqlerrm<>'invalid_description' then raise; end if; end;
 if public.community_guides()->s::text->>'start' is distinct from d::text then raise exception 'owner recommendation'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if (public.community_guides()->s::text) is distinct from jsonb_build_object('rules',c,'welcome','Olá!') then raise exception 'visibility'; end if;
 begin
   perform public.save_community_welcome(s,c,c,'Troca',c);
   raise exception 'member wrote';
 exception when others then if sqlerrm<>'missing_permission:manage_server' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.save_community_guide(s,null,null);
 if public.community_guides() ? s::text then raise exception 'disable'; end if;
 perform public.save_community_guide(s,c,c);
 delete from public.channels where id=c;
 if public.community_guides() ? s::text then raise exception 'stale link'; end if;
 if not exists(select from public.server_audit_logs where server_id=s and details->>'community'='off') then raise exception 'audit'; end if;
end;
$test$;
rollback;
