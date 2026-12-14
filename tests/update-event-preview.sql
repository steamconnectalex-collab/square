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
  e:=public.create_event(s,'Jogos','','',now()+interval '1 day');
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.toggle_event_interest(e);
  begin
    perform public.update_event(e,0,'Troca','','',t);
    raise exception 'member updated';
  exception when others then if sqlerrm <> 'missing_permission:manage_events' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',a::text,true);
  begin
    perform public.update_event(e,0,'Troca','','',now()-interval '1 minute');
    raise exception 'past accepted';
  exception when others then if sqlerrm <> 'past_date' then raise; end if; end;
  perform public.update_event(e,0,'Torneio','Final','Geral',t);
  begin
    perform public.update_event(e,0,'Conflito','','',t);
    raise exception 'stale write';
  exception when others then if sqlerrm <> 'event_changed' then raise; end if; end;
  if not exists(select from public.server_events where id=e and revision=1 and creator_id=a
    and title='Torneio' and description='Final' and place='Geral' and starts_at=t)
    or not exists(select from public.event_interest where event_id=e and user_id=b)
    or not exists(select from public.server_audit_logs where server_id=s and actor_id=a and action='event.updated')
    then raise exception 'failed update or audit'; end if;
end;
$test$;
rollback;
