begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 s uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
begin
 insert into auth.users(id) values(a),(b),(c);
 insert into public.servers(id,owner_id,name) values(s,a,'Teste Shiqi'),(other,a,'Outro servidor');
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member'),(s,c,'member'),(other,b,'member');
 insert into public.server_roles(id,server_id,name,position,permissions,created_by)
   values(r,s,'Equipe',5,array['manage_server','manage_roles'],a);
 perform set_config('request.jwt.claim.sub',a::text,true);
 if has_function_privilege('anon','public.assign_server_role_batch(uuid,uuid[],uuid,boolean)','execute')
   or has_function_privilege('anon','public.set_member_nickname(uuid,uuid,text)','execute')
   or has_column_privilege('authenticated','public.server_members','nickname','update') then raise exception 'grants'; end if;
 begin
   perform public.assign_server_role_batch(s,array[b,b],r,true);
   raise exception 'duplicates';
 exception when others then if sqlerrm<>'invalid_member_selection' then raise; end if; end;
 begin
   perform public.assign_server_role_batch(s,array(select gen_random_uuid() from generate_series(1,51)),r,true);
   raise exception 'batch limit';
 exception when others then if sqlerrm<>'invalid_member_selection' then raise; end if; end;
 begin
   perform public.set_member_nickname(s,b,repeat('a',33));
   raise exception 'nickname too long';
 exception when check_violation then null; end;
 set local role authenticated;
 perform public.set_member_nickname(s,b,'  Azul  ');
 reset role;
 if not exists(select from public.server_members where server_id=s and user_id=b and nickname='Azul')
   or exists(select from public.server_members where server_id=other and user_id=b and nickname is not null)
   then raise exception 'nickname isolation'; end if;
 perform public.set_member_nickname(s,b,'');
 if exists(select from public.server_members where server_id=s and nickname is not null) then raise exception 'clear'; end if;
 begin
   perform public.assign_server_role_batch(s,array[b,'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid],r,true);
   raise exception 'invalid batch accepted';
 exception when others then if sqlerrm<>'not_server_member' then raise; end if; end;
 if exists(select from public.server_member_roles where server_id=s) then raise exception 'partial write'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
   perform public.set_member_nickname(s,c,'Negado');
   raise exception 'permission';
 exception when others then if sqlerrm<>'missing_permission:manage_server' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 set local role authenticated;
 perform public.assign_server_role_batch(s,array[b,c],r,true);
 reset role;
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
   perform public.set_member_nickname(s,c,'Negado');
   raise exception 'nickname hierarchy';
 exception when others then if sqlerrm<>'role_hierarchy_violation' then raise; end if; end;
 begin
   perform public.assign_server_role_batch(s,array[c],r,false);
   raise exception 'role hierarchy';
 exception when others then if sqlerrm<>'role_hierarchy_violation' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.assign_server_role_batch(s,array[b,c],r,false);
 if (select count(*) from public.server_audit_logs where server_id=s and action in ('member.nickname','member.role_removed','member.role_assigned') and actor_id=a)<>6
   then raise exception 'audit'; end if;
end $test$;
rollback;
