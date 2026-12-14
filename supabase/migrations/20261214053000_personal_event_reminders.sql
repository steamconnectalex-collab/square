-- One call per reminder cycle. Only the current member's upcoming events.
create function public.my_event_reminders()
returns table(id uuid, server_id uuid, title text, starts_at timestamptz)
language sql stable security definer set search_path='' as $$
  select e.id,e.server_id,e.title,e.starts_at
  from public.server_members m
  join public.server_events e on e.server_id=m.server_id
  where m.user_id=(select auth.uid())
    and e.starts_at between now()-interval '1 minute' and now()+interval '15 minutes'
    and (exists(select from public.event_interest i where i.event_id=e.id and i.user_id=m.user_id)
      or exists(select from private.event_attendance a where a.event_id=e.id and a.user_id=m.user_id))
  order by e.starts_at,e.id;
$$;
revoke all on function public.my_event_reminders() from public,anon;
grant execute on function public.my_event_reminders() to authenticated;
