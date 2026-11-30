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

create or replace function public.voice_sfu_register(
  p_channel uuid,
  p_session_id text,
  p_track_names text[]
) returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  uid uuid := auth.uid();
begin
  perform private.assert_aal2();
  if uid is null then raise exception 'not_authenticated'; end if;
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
security definer
set search_path = ''
as $function$
declare
  uid uuid := auth.uid();
begin
  perform private.assert_aal2();
  if uid is null then raise exception 'not_authenticated'; end if;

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
    join public.voice_members vm
      on vm.channel_id = s.channel_id
     and vm.user_id = s.user_id
    where s.channel_id = p_channel
      and vm.seen_at > now() - interval '45 seconds'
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
security definer
set search_path = ''
as $function$
declare uid uuid := auth.uid();
begin
  perform private.assert_aal2();
  if uid is null then raise exception 'not_authenticated'; end if;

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
security definer
set search_path = ''
as $function$
declare uid uuid := auth.uid();
begin
  perform private.assert_aal2();
  if uid is null then raise exception 'not_authenticated'; end if;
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
