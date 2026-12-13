begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
 x text:='A'||left(gen_random_uuid()::text,8); y text:='B'||left(gen_random_uuid()::text,8);
 item jsonb;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste de convites',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner');
 insert into public.server_invites(code,server_id,created_by) values(x,s,a),(y,s,a);
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.join_server_with_invite(x);
 perform public.join_server_with_invite(x);
 begin
  perform public.revoke_server_invites_batch(s,array[x,y]);
  raise exception 'unauthorized';
 exception when others then if sqlerrm<>'missing_permission:manage_invites' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 select value into strict item from jsonb_array_elements(public.list_server_invites(s)) where value->>'code'=x;
 if item->>'created_by' is distinct from a::text or jsonb_array_length(item->'recent') is distinct from 1
   then raise exception 'history'; end if;
 for i in 1..11 loop update public.server_invites set uses=uses+1 where code=x; end loop;
 select value into strict item from jsonb_array_elements(public.list_server_invites(s)) where value->>'code'=x;
 if jsonb_array_length(item->'recent')<>10 then raise exception 'history limit'; end if;
 begin
  perform public.revoke_server_invites_batch(s,array[x,'Zinvalid0']);
  raise exception 'invalid batch';
 exception when others then if sqlerrm<>'invalid_invite' then raise; end if; end;
 if jsonb_array_length(public.list_server_invites(s))<>2 then raise exception 'partial'; end if;
 set local role authenticated;
 perform public.revoke_server_invites_batch(s,array[x,y]);
 reset role;
 if (select count(*) from public.server_audit_logs where server_id=s and action='invite.revoked')<>2
 or exists(select from public.server_audit_logs l where server_id=s and (strpos(l::text,x)>0 or strpos(l::text,y)>0))
 then raise exception 'audit'; end if;
end $test$;
rollback;
