create function private.deliver_event_update(item public.server_events, is_cancelled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  delete from private.event_notices where changed_at < now()-interval '7 days';
  delete from private.event_notices where event_id=item.id;
  if not exists(select from public.servers where id=item.server_id) then return; end if;
  insert into private.event_notices(server_id,user_id,event_id,title,starts_at,place,cancelled)
    select item.server_id,m.user_id,item.id,item.title,item.starts_at,item.place,is_cancelled
    from public.server_members m join (
      select user_id from public.event_interest where event_id=item.id
      union
      select user_id from private.event_attendance where event_id=item.id
    ) recipients on recipients.user_id=m.user_id
    where m.server_id=item.server_id and m.user_id is distinct from auth.uid();
end;
$$;
revoke all on function private.deliver_event_update(public.server_events,boolean) from public,anon,authenticated;

create or replace function private.queue_event_notice() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  item public.server_events;
begin
  if tg_op='DELETE' then
    item := old;
  else
    if (old.title,old.description,old.place,old.starts_at) is not distinct from
       (new.title,new.description,new.place,new.starts_at) then return new; end if;
    item := new;
  end if;
  perform private.deliver_event_update(item,tg_op='DELETE');
  return item;
end;
$$;

create or replace function public.save_room_event(p_server uuid,p_event uuid,p_revision integer,p_title text,
 p_description text,p_place text,p_starts timestamptz,p_channel uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare eid uuid:=p_event;
 old_room uuid;
 item public.server_events;
begin
 perform private.assert_aal2();
 if auth.uid() is null or public.has_server_permission(p_server,'manage_events') is not true
 then raise exception 'missing_permission:manage_events'; end if;
 if p_channel is not null then
  if not exists(select from public.channels where id=p_channel and server_id=p_server and kind='voice'
   and private.has_channel_permission(id,'view_channel',auth.uid())
   and private.has_channel_permission(id,'connect',auth.uid()))
  then raise exception 'invalid_event_room'; end if;
  p_place:='Canal de voz';
 end if;
 if eid is null then
  eid:=public.create_event(p_server,p_title,p_description,p_place,p_starts);
 else
  if not exists(select from public.server_events where id=eid and server_id=p_server)
  then raise exception 'event_changed'; end if;
  select channel_id into old_room from private.event_voice where event_id=eid and revision=p_revision;
  perform public.update_event(eid,p_revision,p_title,p_description,p_place,p_starts);
 end if;
 delete from private.event_voice where event_id=eid;
 if p_channel is not null then
  insert into private.event_voice(event_id,revision,channel_id)
   select id,revision,p_channel from public.server_events where id=eid;
 end if;
 -- Notices and calendars never contain private room identifiers.
 if p_event is not null and old_room is distinct from p_channel then
  select * into item from public.server_events where id=eid;
  item.place:=case when p_channel is null then 'Vínculo com sala removido' else 'Sala de voz alterada' end;
  perform private.deliver_event_update(item,false);
 end if;
 return eid;
end;
$$;

create or replace function private.reply_server_command() returns trigger language plpgsql security definer set search_path='' as $$
declare b private.server_command_bots%rowtype;
 agenda text;
begin
 select * into b from private.server_command_bots where channel_id=new.channel_id and enabled and command=lower(btrim(new.content)) for update;
 if not found or b.last_at>clock_timestamp()-interval '10 seconds' then return new; end if;
 if coalesce('manage_server'=any(private.server_user_permissions(b.server_id,b.manager))
    and private.has_channel_permission(b.channel_id,'view_channel',b.manager)
    and private.has_channel_permission(b.channel_id,'send_messages',b.manager)
    and private.has_channel_permission(b.channel_id,'view_channel',new.author_id)
    and private.has_channel_permission(b.channel_id,'send_messages',new.author_id),false) then
  if b.app_key='agenda' then
   select string_agg(to_char(starts_at at time zone 'America/Sao_Paulo','DD/MM HH24:MI') || ' · ' ||
     regexp_replace(title,'[[:cntrl:]]+',' ','g'), E'\n' order by starts_at,id)
    into agenda from (
     select id,title,starts_at from public.server_events
      where server_id=b.server_id and starts_at>statement_timestamp()
      order by starts_at,id limit 3
    ) upcoming;
   b.reply:=b.reply || E'\n' || coalesce(E'Próximos eventos (horário de Brasília)\n'||agenda,'Nenhum evento agendado.');
  end if;
  update private.server_command_bots set last_at=clock_timestamp(),
   events=jsonb_build_array(jsonb_build_object('at',clock_timestamp(),'body',b.reply))||(events-9) where id=b.id;
 end if;
 return new;
end $$;
