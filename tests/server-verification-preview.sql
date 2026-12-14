begin;
do $test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); old_member uuid:=gen_random_uuid();
  s uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); v uuid:=gen_random_uuid();
  state jsonb; ver uuid; msg bigint;
begin
  insert into auth.users(id,created_at) values(a,now()),(b,now()),(old_member,now());
  perform set_config('request.jwt.claim.sub',a::text,true);
  insert into public.servers(id,name,owner_id) values(s,'Teste',a);
  insert into public.server_members(server_id,user_id,role,joined_at)
    values(s,a,'owner',now()-interval '1 day'),(s,old_member,'member',now()-interval '1 hour');
  insert into public.channels(id,server_id,name,kind) values(c,s,'Texto','text'),(v,s,'Voz','voice');
  begin
    perform public.set_server_verification(s,4);
    raise exception 'invalid level accepted';
  exception when others then if sqlerrm<>'invalid_permission_scope' then raise; end if; end;
  insert into public.messages(channel_id,author_id,content) values(c,a,'Teste de reação') returning id into msg;
  perform public.set_server_verification(s,1);
  insert into public.server_members(server_id,user_id,role) values(s,b,'member');
  perform set_config('request.jwt.claim.sub',b::text,true);
  state:=public.my_server_verification()->s::text;
  if state->>'email' is distinct from 'true' or private.can_post(c) or private.has_channel_permission(v,'connect',b)
    or not private.has_channel_permission(c,'view_channel',b) then raise exception 'basic %',state; end if;
  begin
    perform public.set_server_verification(s,0);
    raise exception 'member changed level';
  exception when others then if sqlerrm<>'missing_permission:manage_server' then raise; end if; end;
  begin
    perform public.toggle_reaction(msg,'👍');
    raise exception 'reaction before clearance';
  exception when others then if sqlerrm<>'not_member' then raise; end if; end;
  update auth.users set email_confirmed_at=now() where id=b;
  if not private.can_post(c) then raise exception 'basic confirmed'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.set_server_verification(s,2);
  perform set_config('request.jwt.claim.sub',b::text,true);
  if private.can_post(c) then raise exception 'young account'; end if;
  update auth.users set created_at=now()-interval '5 minutes' where id=b;
  if not private.can_post(c) then raise exception 'account boundary'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.set_server_verification(s,3);
  perform set_config('request.jwt.claim.sub',old_member::text,true);
  if not private.can_post(c) then raise exception 'retroactive'; end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  if private.can_post(c) or private.has_channel_permission(v,'connect',b) then raise exception 'new member'; end if;
  update private.server_verification set applies_from=now()-interval '20 minutes' where server_id=s;
  update public.server_members set joined_at=now()-interval '10 minutes' where server_id=s and user_id=b;
  if not private.can_post(c) or not private.has_channel_permission(v,'connect',b) then raise exception 'membership boundary'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  ver:=(public.publish_server_rules(s,null,'Respeito')->>'version')::uuid;
  update private.server_rules set applies_from=now()-interval '20 minutes' where server_id=s;
  perform set_config('request.jwt.claim.sub',b::text,true);
  if private.can_post(c) then raise exception 'rules bypass'; end if;
  begin
    perform public.toggle_reaction(msg,'👍');
    raise exception 'reaction before clearance';
  exception when others then if sqlerrm<>'not_member' then raise; end if; end;
  perform public.accept_server_rules(s,ver);
  if not private.can_post(c) then raise exception 'accepted'; end if;
  perform public.toggle_reaction(msg,'👍');
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.set_server_verification(s,0);
  if public.my_server_verification() ? s::text or
    (select count(*) from public.server_audit_logs where server_id=s and details ? 'verification')<>4
    then raise exception 'disable or audit'; end if;
end;
$test$;
rollback;
