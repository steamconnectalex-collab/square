begin;
do $test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
  s uuid:=gen_random_uuid(); e uuid;
begin
  insert into auth.users(id) values(a),(b),(outsider);
  perform set_config('request.jwt.claim.sub',a::text,true);
  insert into public.servers(id,name,owner_id) values(s,'Teste',a);
  insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
  e:=public.create_event(s,'Jogos','','',now()+interval '1 day');
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.toggle_event_interest(e);
  perform public.set_event_attendance(e,true);
  perform public.set_event_attendance(e,true);
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  if public.event_attendees(array[e],false)<>'{}'::jsonb then raise exception 'outsider read'; end if;
  begin
    perform public.set_event_attendance(e,true);
    raise exception 'outsider write';
  exception when others then if sqlerrm<>'not_member' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.update_event(e,0,'Final','','',now()+interval '2 days');
  if public.event_attendees(array[e],false)<>jsonb_build_object(e,jsonb_build_array(b))
    or public.event_attendees(array[e],true)<>'{}'::jsonb then raise exception 'reschedule or self'; end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.set_event_attendance(e,false);
  if public.event_attendees(array[e],false)<>'{}'::jsonb or
    not exists(select from public.event_interest where event_id=e and user_id=b)
    then raise exception 'cancel'; end if;
  perform public.set_event_attendance(e,true);
  perform set_config('request.jwt.claim.sub',a::text,true);
  delete from public.server_members where server_id=s and user_id=b;
  if public.event_attendees(array[e],false)<>'{}'::jsonb then raise exception 'removed member'; end if;
  perform public.set_event_attendance(e,true);
  perform public.delete_event(e);
  if exists(select from private.event_attendance where event_id=e) then raise exception 'deleted event'; end if;
end;
$test$;
rollback;
