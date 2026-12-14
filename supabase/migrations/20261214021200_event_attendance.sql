create table private.event_attendance (
  event_id uuid not null references public.server_events(id) on delete cascade,
  server_id uuid not null,
  user_id uuid not null,
  confirmed_at timestamptz not null default now(),
  primary key(event_id,user_id),
  foreign key(server_id,user_id) references public.server_members(server_id,user_id) on delete cascade
);
create index event_attendance_member_idx on private.event_attendance(server_id,user_id);
alter table private.event_attendance enable row level security;
revoke all on private.event_attendance from public, anon, authenticated;

create function public.set_event_attendance(p_event uuid,p_going boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  sid uuid;
  starts timestamptz;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  select e.server_id,e.starts_at into sid,starts from public.server_events e
    join public.server_members m on m.server_id=e.server_id and m.user_id=uid
    where e.id=p_event for share of e;
  if not found then raise exception 'not_member'; end if;
  if p_going is true then
    if starts <= clock_timestamp() then raise exception 'event_changed'; end if;
    insert into private.event_attendance(event_id,server_id,user_id)
      values(p_event,sid,uid) on conflict do nothing;
  elsif p_going is false then
    delete from private.event_attendance where event_id=p_event and user_id=uid;
  end if;
end;
$$;

create function public.event_attendees(p_events uuid[],p_self boolean)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_object_agg(event_id,guests),'{}'::jsonb)
  from (
    select a.event_id,jsonb_agg(a.user_id order by a.confirmed_at,a.user_id) guests
    from private.event_attendance a
    join public.server_members m on m.server_id=a.server_id and m.user_id=(select auth.uid())
    where a.event_id=any(p_events) and (not p_self or a.user_id=m.user_id)
    group by a.event_id
  ) r;
$$;
revoke all on function public.set_event_attendance(uuid,boolean), public.event_attendees(uuid[],boolean) from public, anon;
grant execute on function public.set_event_attendance(uuid,boolean), public.event_attendees(uuid[],boolean) to authenticated;
