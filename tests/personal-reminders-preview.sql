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
  if has_function_privilege('anon','public.my_event_reminders()','execute') then raise exception 'anonymous grant'; end if;
  e:=public.create_event(s,'Agora','','',now()+interval '10 minutes');
  perform public.toggle_event_interest(e);
  perform public.toggle_event_interest(public.create_event(s,'Depois','','',t));
  if (select count(*) from public.my_event_reminders())<>1 then raise exception 'time window'; end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  if exists(select from public.my_event_reminders()) then raise exception 'cross account'; end if;
  perform public.set_event_attendance(e,true);
  if not exists(select from public.my_event_reminders() where id=e) then raise exception 'attendance'; end if;
  perform public.toggle_event_interest(e);
  if (select count(*) from public.my_event_reminders())<>1 then raise exception 'duplicate'; end if;
  delete from public.server_members where server_id=s and user_id=b;
  if exists(select from public.my_event_reminders()) then raise exception 'former member'; end if;
end;
$test$;
rollback;
