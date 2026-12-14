begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); old_member uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
 s uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); ver uuid; newer uuid; reply jsonb;
begin
 insert into auth.users(id) values(a),(b),(old_member),(outsider);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste',a);
 insert into public.server_members(server_id,user_id,role,joined_at)
   values(s,a,'owner',now()-interval '1 day'),(s,old_member,'member',now()-interval '1 hour');
 insert into public.channels(id,server_id,name,kind) values(c,s,'Texto','text'),(v,s,'Voz','voice');
 ver:=(public.publish_server_rules(s,null,'Respeito')->>'version')::uuid;
 if ver is null or private.rules_pending(s,old_member) then raise exception 'retroactive'; end if;
 insert into public.server_members(server_id,user_id,role,joined_at) values(s,b,'member',now());
 perform set_config('request.jwt.claim.sub',outsider::text,true);
 if public.my_server_rules() ? s::text then raise exception 'private'; end if;
 begin
   perform public.accept_server_rules(s,ver);
   raise exception 'outsider';
 exception when others then if sqlerrm<>'not_member' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if private.can_post(c) or private.has_channel_permission(v,'connect',b) or private.has_channel_permission(v,'speak',b)
   or not private.has_channel_permission(c,'view_channel',b) then raise exception 'pending'; end if;
 begin
   perform public.voice_join(v);
   raise exception 'legacy voice allowed';
 exception when others then if sqlerrm<>'missing_channel_permission:connect' then raise; end if; end;
 begin
   perform public.voice_join_session(v,gen_random_uuid());
   raise exception 'voice allowed';
 exception when others then if sqlerrm<>'missing_channel_permission:connect' then raise; end if; end;
 begin
   perform public.publish_server_rules(s,ver,'');
   raise exception 'member changed rules';
 exception when others then if sqlerrm<>'missing_permission:manage_server' then raise; end if; end;
 reply:=public.accept_server_rules(s,ver);
 perform public.accept_server_rules(s,ver);
 if reply->>'pending' is distinct from 'false' or not private.can_post(c) or not private.has_channel_permission(v,'connect',b)
    or (select count(*) from public.server_audit_logs where server_id=s and actor_id=b and details->>'rules'='accept')<>1
 then raise exception 'accept %',reply; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 newer:=(public.publish_server_rules(s,ver,'Respeito e educação')->>'version')::uuid;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if private.can_post(c) or private.rules_pending(s,old_member) then raise exception 'revision'; end if;
 begin
   perform public.accept_server_rules(s,ver);
   raise exception 'stale accepted';
 exception when others then if sqlerrm<>'rules_changed' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.publish_server_rules(s,newer,'');
 if private.rules_pending(s,b) then raise exception 'disable'; end if;
end;
$test$;
rollback;
