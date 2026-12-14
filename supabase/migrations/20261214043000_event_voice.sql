-- Keep private channel identifiers out of public event records and notices.
create table private.event_voice (
 event_id uuid primary key references public.server_events(id) on delete cascade,
 revision integer not null,
 channel_id uuid references public.channels(id) on delete set null
);
alter table private.event_voice enable row level security;
revoke all on private.event_voice from public,anon,authenticated;

create function public.event_rooms(p_server uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(e.id,case when
   private.has_channel_permission(v.channel_id,'view_channel',auth.uid())
   and private.has_channel_permission(v.channel_id,'connect',auth.uid())
   then v.channel_id end),'{}'::jsonb)
 from public.server_events e join private.event_voice v on e.id=v.event_id and e.revision=v.revision
 where e.server_id=p_server and e.starts_at>=now()-interval '1 hour'
 and exists(select from public.server_members m where m.server_id=p_server and m.user_id=auth.uid())
$$;

create function public.save_room_event(p_server uuid,p_event uuid,p_revision integer,p_title text,
 p_description text,p_place text,p_starts timestamptz,p_channel uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare eid uuid:=p_event;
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
  perform public.update_event(eid,p_revision,p_title,p_description,p_place,p_starts);
 end if;
 delete from private.event_voice where event_id=eid;
 if p_channel is not null then
  insert into private.event_voice(event_id,revision,channel_id)
   select id,revision,p_channel from public.server_events where id=eid;
 end if;
 return eid;
end;
$$;
revoke all on function public.event_rooms(uuid),public.save_room_event(uuid,uuid,integer,text,text,text,timestamptz,uuid) from public,anon;
grant execute on function public.event_rooms(uuid),public.save_room_event(uuid,uuid,integer,text,text,text,timestamptz,uuid) to authenticated;
