begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
 t uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
 rec record; n integer;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste histórico',a),(t,'Outro',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member'),(t,a,'owner');
 insert into public.channels(id,server_id,name,kind) values(c,s,'Inicial','text');
 update public.channels set name='Final',slow_seconds=30,description='texto-excluido' where id=c;
 insert into public.server_roles(id,server_id,name,position,permissions,created_by)
   values(r,s,'Equipe',5,array['manage_channels'],a);
 update public.server_roles set permissions=array['manage_invites'] where id=r;
 set local role authenticated;
 select * into strict rec from public.list_server_audit_log(s,'channel','Final',null,null,50,a,now(),now()+interval '1 day');
 if rec.details->'changes' is distinct from '{"name":["Inicial","Final"],"slow_seconds":[0,30]}'::jsonb
   or rec.details::text like '%texto-excluido%' then raise exception 'diff'; end if;
 if not exists(select from public.list_server_audit_log(s) where action='role.updated' and
   details->'changes'->'permissions'='[["manage_channels"],["manage_invites"]]'::jsonb) then raise exception 'roles'; end if;
 if exists(select from public.list_server_audit_log(s,p_actor=>b)) or
    exists(select from public.list_server_audit_log(s,p_until=>now())) or
    exists(select from public.list_server_audit_log(s) where server_id<>s)
   then raise exception 'filter'; end if;
 select count(*) into n from public.list_server_audit_log(s,p_actor=>a);
 select * into strict rec from public.list_server_audit_log(s,p_limit=>1,p_actor=>a);
 if (select count(*) from public.list_server_audit_log(s,p_before=>rec.created_at,p_before_id=>rec.id,p_actor=>a))<>n-1
   then raise exception 'cursor'; end if;
 begin
  perform public.list_server_audit_log(s,p_from=>now(),p_until=>now());
  raise exception 'invalid range accepted';
 exception when others then if sqlerrm<>'invalid_audit_period' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
  perform public.list_server_audit_log(s,p_actor=>a);
  raise exception 'unauthorized';
 exception when others then if sqlerrm<>'missing_permission:view_audit_log' then raise; end if; end;
 reset role;
end $test$;
rollback;
