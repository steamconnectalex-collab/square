-- 0029: vínculo seguro entre presença em voz e publicações do Cloudflare SFU.
-- O navegador nunca grava session_id diretamente: somente RPCs autenticadas,
-- que validam a presença ativa do próprio usuário em um canal de voz.
begin;

create table if not exists public.voice_sfu_sessions (
  channel_id uuid not null references public.channels(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id text not null,
  track_names text[] not null,
  updated_at timestamptz not null default now(),
  primary key (channel_id, user_id),
  constraint voice_sfu_session_id_format
    check (session_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  constraint voice_sfu_track_names_valid
    check (
      cardinality(track_names) between 1 and 3
      and track_names <@ array['audio', 'video', 'screen']::text[]
    ),
  constraint voice_sfu_session_id_unique unique (session_id)
);

alter table public.voice_sfu_sessions enable row level security;
revoke all on public.voice_sfu_sessions from public, anon, authenticated;

-- Harden SFU registry RPCs without adding SECURITY DEFINER functions to public.
-- Access is scoped by RLS to the caller's own row or active voice-room members.

alter table public.voice_sfu_sessions enable row level security;
revoke all on table public.voice_sfu_sessions from public, anon, authenticated;
grant select, insert, update, delete on table public.voice_sfu_sessions to authenticated;

drop policy if exists voice_sfu_sessions_select_active on public.voice_sfu_sessions;
create policy voice_sfu_sessions_select_active
on public.voice_sfu_sessions
for select
to authenticated
using (
  user_id = (select auth.uid())
  or (
    (select auth.jwt() ->> 'aal') = 'aal2'
    and exists (
      select 1
      from public.channels c
      join public.voice_members self_vm on self_vm.channel_id = c.id
      join public.voice_members publisher_vm on publisher_vm.channel_id = c.id
      where c.id = voice_sfu_sessions.channel_id
        and c.kind = 'voice'
        and self_vm.user_id = (select auth.uid())
        and self_vm.seen_at > now() - interval '45 seconds'
        and publisher_vm.user_id = voice_sfu_sessions.user_id
        and publisher_vm.seen_at > now() - interval '45 seconds'
    )
  )
);

drop policy if exists voice_sfu_sessions_insert_own on public.voice_sfu_sessions;
create policy voice_sfu_sessions_insert_own
on public.voice_sfu_sessions
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and (select auth.jwt() ->> 'aal') = 'aal2'
  and exists (
    select 1
    from public.channels c
    join public.voice_members vm on vm.channel_id = c.id
    where c.id = voice_sfu_sessions.channel_id
      and c.kind = 'voice'
      and vm.user_id = (select auth.uid())
      and vm.seen_at > now() - interval '45 seconds'
  )
);

drop policy if exists voice_sfu_sessions_update_own on public.voice_sfu_sessions;
create policy voice_sfu_sessions_update_own
on public.voice_sfu_sessions
for update
to authenticated
using (
  user_id = (select auth.uid())
  and (select auth.jwt() ->> 'aal') = 'aal2'
  and exists (
    select 1
    from public.channels c
    join public.voice_members vm on vm.channel_id = c.id
    where c.id = voice_sfu_sessions.channel_id
      and c.kind = 'voice'
      and vm.user_id = (select auth.uid())
      and vm.seen_at > now() - interval '45 seconds'
  )
)
with check (
  user_id = (select auth.uid())
  and (select auth.jwt() ->> 'aal') = 'aal2'
  and exists (
    select 1
    from public.channels c
    join public.voice_members vm on vm.channel_id = c.id
    where c.id = voice_sfu_sessions.channel_id
      and c.kind = 'voice'
      and vm.user_id = (select auth.uid())
      and vm.seen_at > now() - interval '45 seconds'
  )
);

drop policy if exists voice_sfu_sessions_delete_own on public.voice_sfu_sessions;
create policy voice_sfu_sessions_delete_own
on public.voice_sfu_sessions
for delete
to authenticated
using (
  user_id = (select auth.uid())
  and (select auth.jwt() ->> 'aal') = 'aal2'
  and exists (
    select 1
    from public.channels c
    join public.voice_members vm on vm.channel_id = c.id
    where c.id = voice_sfu_sessions.channel_id
      and c.kind = 'voice'
      and vm.user_id = (select auth.uid())
      and vm.seen_at > now() - interval '45 seconds'
  )
);

create or replace function public.voice_sfu_register(
  p_channel uuid,
  p_session_id text,
  p_track_names text[]
) returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then raise exception 'aal2_required'; end if;
  if p_channel is null
     or p_session_id is null
     or p_session_id !~ '^[A-Za-z0-9_-]{1,128}$'
     or p_track_names is null
     or cardinality(p_track_names) < 1
     or cardinality(p_track_names) > 3
     or not (p_track_names <@ array['audio', 'video', 'screen']::text[])
     or cardinality(p_track_names) <> (
       select count(distinct track_name) from unnest(p_track_names) as t(track_name)
     ) then
    raise exception 'invalid_sfu_publication';
  end if;

  if not exists (
    select 1
    from public.channels c
    join public.voice_members vm on vm.channel_id = c.id
    where c.id = p_channel
      and c.kind = 'voice'
      and vm.user_id = uid
      and vm.seen_at > now() - interval '45 seconds'
  ) then
    raise exception 'not_in_voice';
  end if;

  insert into public.voice_sfu_sessions (
    channel_id, user_id, session_id, track_names, updated_at
  ) values (
    p_channel, uid, p_session_id, p_track_names, now()
  )
  on conflict (channel_id, user_id) do update
    set session_id = excluded.session_id,
        track_names = excluded.track_names,
        updated_at = now();
end;
$function$;

create or replace function public.voice_sfu_list(p_channel uuid)
returns table (
  user_id uuid,
  session_id text,
  track_names text[]
)
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then raise exception 'aal2_required'; end if;

  if not exists (
    select 1
    from public.channels c
    join public.voice_members vm on vm.channel_id = c.id
    where c.id = p_channel
      and c.kind = 'voice'
      and vm.user_id = uid
      and vm.seen_at > now() - interval '45 seconds'
  ) then
    raise exception 'not_in_voice';
  end if;

  return query
    select s.user_id, s.session_id, s.track_names
    from public.voice_sfu_sessions s
    where s.channel_id = p_channel
      and s.user_id <> uid
    order by s.updated_at;
end;
$function$;

create or replace function public.voice_sfu_get_own(p_channel uuid)
returns table (
  session_id text,
  track_names text[]
)
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then raise exception 'aal2_required'; end if;

  if not exists (
    select 1
    from public.channels c
    join public.voice_members vm on vm.channel_id = c.id
    where c.id = p_channel
      and c.kind = 'voice'
      and vm.user_id = uid
      and vm.seen_at > now() - interval '45 seconds'
  ) then
    raise exception 'not_in_voice';
  end if;

  return query
    select s.session_id, s.track_names
    from public.voice_sfu_sessions s
    where s.channel_id = p_channel and s.user_id = uid;
end;
$function$;

create or replace function public.voice_sfu_unregister(p_channel uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then raise exception 'aal2_required'; end if;

  delete from public.voice_sfu_sessions
   where channel_id = p_channel and user_id = uid;
end;
$function$;

revoke all on function public.voice_sfu_register(uuid, text, text[]) from public, anon;
revoke all on function public.voice_sfu_list(uuid) from public, anon;
revoke all on function public.voice_sfu_unregister(uuid) from public, anon;
revoke all on function public.voice_sfu_get_own(uuid) from public, anon;
grant execute on function public.voice_sfu_register(uuid, text, text[]) to authenticated;
grant execute on function public.voice_sfu_list(uuid) to authenticated;
grant execute on function public.voice_sfu_unregister(uuid) to authenticated;
grant execute on function public.voice_sfu_get_own(uuid) to authenticated;

commit;
