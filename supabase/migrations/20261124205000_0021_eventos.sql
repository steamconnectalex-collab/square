create table if not exists public.server_events (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id) on delete cascade,
  creator_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  description text not null default '' check (char_length(description) <= 500),
  place text not null default '' check (char_length(place) <= 80),
  starts_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists server_events_srv_idx on public.server_events (server_id, starts_at);
create table if not exists public.event_interest (
  event_id uuid not null references public.server_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.server_events enable row level security;
alter table public.event_interest enable row level security;
revoke all on public.server_events, public.event_interest from anon, authenticated;
grant select on public.server_events, public.event_interest to authenticated;
grant all on public.server_events, public.event_interest to service_role;
create policy events_select_member on public.server_events for select to authenticated
  using (exists (select 1 from public.server_members sm where sm.server_id = server_events.server_id and sm.user_id = (select auth.uid())));
create policy interest_select_member on public.event_interest for select to authenticated
  using (exists (select 1 from public.server_events e join public.server_members sm on sm.server_id = e.server_id where e.id = event_interest.event_id and sm.user_id = (select auth.uid())));

create or replace function public.create_event(p_server uuid, p_title text, p_description text, p_place text, p_starts timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); eid uuid; t text := btrim(coalesce(p_title, ''));
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.servers s where s.id = p_server and s.owner_id = me) then raise exception 'not_owner'; end if;
  if char_length(t) < 2 or char_length(t) > 80 then raise exception 'invalid_title'; end if;
  if p_starts is null or p_starts < now() - interval '5 minutes' then raise exception 'past_date'; end if;
  if (select count(*) from public.server_events e where e.server_id = p_server and e.starts_at > now()) >= 25 then raise exception 'too_many_events'; end if;
  insert into public.server_events (server_id, creator_id, title, description, place, starts_at)
  values (p_server, me, t, left(btrim(coalesce(p_description, '')), 500), left(btrim(coalesce(p_place, '')), 80), p_starts) returning id into eid;
  return eid;
end $$;
create or replace function public.delete_event(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.server_events e using public.servers s where e.id = p_event and s.id = e.server_id and s.owner_id = auth.uid();
end $$;
create or replace function public.toggle_event_interest(p_event uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); n int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.server_events e join public.server_members sm on sm.server_id = e.server_id where e.id = p_event and sm.user_id = me) then raise exception 'not_member'; end if;
  delete from public.event_interest where event_id = p_event and user_id = me;
  get diagnostics n = row_count;
  if n > 0 then return false; end if;
  insert into public.event_interest (event_id, user_id) values (p_event, me);
  return true;
end $$;
revoke all on function public.create_event(uuid, text, text, text, timestamptz), public.delete_event(uuid), public.toggle_event_interest(uuid) from public, anon;
grant execute on function public.create_event(uuid, text, text, text, timestamptz), public.delete_event(uuid), public.toggle_event_interest(uuid) to authenticated;
