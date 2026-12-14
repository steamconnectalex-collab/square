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
  insert into public.channels(id,server_id,name,kind) values(a,s,'Privada A','voice'),(b,s,'Privada B','voice'),(s,s,'Chat','text');
  perform public.server_app_directory(s,'install','agenda',s,'Confira');
  insert into public.messages(channel_id,author_id,content) values(s,a,'!agenda');
  if public.channel_chat_hooks(s)#>>'{0,events,0,body}' is distinct from E'Confira\nNenhum evento agendado.' then raise exception 'empty'; end if;
  e:=public.save_room_event(s,null,null,'Jogos','','',t,a);
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.set_event_attendance(e,true);
  perform public.toggle_event_interest(e);
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.save_room_event(s,e,0,'Jogos','','',t,b);
  if public.event_notices(s)<>'[]'::jsonb then raise exception 'actor'; end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  if public.event_notices(s)#>>'{0,place}' is distinct from 'Sala de voz alterada' or jsonb_array_length(public.event_notices(s))<>1 then raise exception 'recipient'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.create_event(s,'Último','','',t+interval '2 days');
  perform public.create_event(s,'Depois','','',t+interval '1 day');
  perform public.create_event(s,'Primeiro','','',t-interval '1 day');
  update private.server_command_bots set last_at=null where server_id=s;
  insert into public.messages(channel_id,author_id,content) values(s,b,'!agenda');
  if coalesce(public.channel_chat_hooks(s)#>>'{0,events,0,body}','') not like 'Confira%Brasília%Primeiro%Jogos%Depois'
   or (public.channel_chat_hooks(s)#>>'{0,events,0,body}') like '%Privada%' then raise exception 'agenda order'; end if;
end;
$test$;
rollback;
