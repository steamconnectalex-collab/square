begin;
do $test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
  e uuid; t timestamptz:=now()+interval '2 days';
begin
  insert into auth.users(id) values(a),(b);
  perform set_config('request.jwt.claim.sub',a::text,true);
  insert into public.servers(id,name,owner_id) values(s,'Teste',a);
  insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
  insert into public.channels(id,server_id,name,kind) values(a,s,'Geral','voice'),(b,s,'Chat','text');
  begin
    perform public.save_room_event(s,null,null,'Jogos','','',t,b);
    raise exception 'text allowed';
  exception when others then if sqlerrm<>'invalid_event_room' then raise; end if; end;
  e:=public.save_room_event(s,null,null,'Jogos','','',t,a);
  if public.event_rooms(s)->>e::text is distinct from a::text then raise exception 'owner room'; end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  if public.event_rooms(s)->>e::text is distinct from a::text then raise exception 'member room'; end if;
  begin
    perform public.save_room_event(s,e,0,'Troca','','',t,a);
    raise exception 'member updated';
  exception when others then if sqlerrm<>'missing_permission:manage_events' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',a::text,true);
  insert into public.server_permission_overrides(server_id,scope_type,scope_id,target_type,target_id,deny_permissions)
    values(s,'channel',a,'member',b,array['connect']);
  perform set_config('request.jwt.claim.sub',b::text,true);
  if public.event_rooms(s)->e::text is distinct from 'null'::jsonb then raise exception 'restricted room exposed'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  delete from public.channels where id=a;
  if public.event_rooms(s)->e::text is distinct from 'null'::jsonb then raise exception 'deleted room'; end if;
  perform public.save_room_event(s,e,0,'Jogos','','Auditório',t,null);
  if public.event_rooms(s)<>'{}'::jsonb then raise exception 'unlink'; end if;
end;
$test$;
rollback;
