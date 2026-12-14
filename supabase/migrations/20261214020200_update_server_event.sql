alter table public.server_events add column revision integer not null default 0;

create function public.update_event(p_event uuid, p_revision integer, p_title text,
  p_description text, p_place text, p_starts timestamptz)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  sid uuid;
  title_clean text := btrim(coalesce(p_title, ''));
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  select server_id into sid from public.server_events where id = p_event;
  if sid is null or public.has_server_permission(sid, 'manage_events') is not true then
    raise exception 'missing_permission:manage_events';
  end if;
  if char_length(title_clean) not between 2 and 80 then raise exception 'invalid_title'; end if;
  if p_starts is null or not isfinite(p_starts) or p_starts <= clock_timestamp() then
    raise exception 'past_date';
  end if;
  update public.server_events
    set title = title_clean, description = left(btrim(coalesce(p_description,'')),500),
        place = left(btrim(coalesce(p_place,'')),80), starts_at = p_starts, revision = revision + 1
    where id = p_event and server_id = sid and revision = p_revision and starts_at > clock_timestamp();
  if not found then raise exception 'event_changed'; end if;
end;
$$;
revoke all on function public.update_event(uuid,integer,text,text,text,timestamptz) from public, anon;
grant execute on function public.update_event(uuid,integer,text,text,text,timestamptz) to authenticated;
