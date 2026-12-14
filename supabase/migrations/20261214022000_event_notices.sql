-- Keep cancellation details even after the event and its RSVPs are deleted.
create table private.event_notices (
  id uuid not null default gen_random_uuid() primary key,
  server_id uuid not null,
  user_id uuid not null,
  event_id uuid not null,
  title text not null,
  starts_at timestamptz not null,
  place text not null,
  cancelled boolean not null,
  changed_at timestamptz not null default now(),
  unique(user_id,event_id),
  foreign key(server_id,user_id) references public.server_members(server_id,user_id) on delete cascade
);
alter table private.event_notices enable row level security;
revoke all on private.event_notices from public,anon,authenticated;
create index event_notices_event on private.event_notices(event_id);
create index event_notices_expiry on private.event_notices(changed_at);
create index event_notices_member on private.event_notices(server_id,user_id);

create function private.queue_event_notice() returns trigger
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
  delete from private.event_notices where changed_at < now()-interval '7 days';
  delete from private.event_notices where event_id=item.id;
  if not exists(select from public.servers where id=item.server_id) then return item; end if;
  insert into private.event_notices(server_id,user_id,event_id,title,starts_at,place,cancelled)
    select item.server_id,m.user_id,item.id,item.title,item.starts_at,item.place,tg_op='DELETE'
    from public.server_members m join (
      select user_id from public.event_interest where event_id=item.id
      union
      select user_id from private.event_attendance where event_id=item.id
    ) recipients on recipients.user_id=m.user_id
    where m.server_id=item.server_id and m.user_id is distinct from auth.uid();
  return item;
end;
$$;
revoke all on function private.queue_event_notice() from public,anon,authenticated;
create trigger queue_event_notice before update or delete on public.server_events
for each row execute function private.queue_event_notice();

create function public.event_notices(p_server uuid default null,p_read uuid[] default '{}')
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if cardinality(p_read)>0 then
    delete from private.event_notices where user_id=uid and server_id=p_server and id=any(p_read);
  end if;
  return coalesce((select jsonb_agg(to_jsonb(n) order by n.changed_at desc) from (
    select id,server_id,title,starts_at,place,cancelled,changed_at
    from private.event_notices where user_id=uid and (p_server is null or server_id=p_server)
    and changed_at>=now()-interval '7 days' order by changed_at desc limit 50
  ) n),'[]'::jsonb);
end;
$$;
revoke all on function public.event_notices(uuid,uuid[]) from public,anon;
grant execute on function public.event_notices(uuid,uuid[]) to authenticated;
