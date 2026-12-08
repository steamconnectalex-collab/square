-- Track authenticated viewers for live camera and screen-share broadcasts.
create table if not exists public.voice_media_viewers (
  channel_id uuid not null,
  viewer_user_id uuid not null,
  viewer_session_id uuid not null,
  target_user_id uuid not null,
  media_kind text not null check (media_kind in ('camera', 'screen')),
  seen_at timestamptz not null default now(),
  primary key (viewer_user_id, viewer_session_id, target_user_id)
);

create index if not exists voice_media_viewers_channel_seen_idx
  on public.voice_media_viewers (channel_id, seen_at desc);
create index if not exists voice_media_viewers_target_seen_idx
  on public.voice_media_viewers (channel_id, target_user_id, media_kind, seen_at desc);

alter table public.voice_media_viewers enable row level security;
drop policy if exists voice_media_viewers_select on public.voice_media_viewers;
create policy voice_media_viewers_select
  on public.voice_media_viewers
  for select
  to authenticated
  using (private.is_voice_channel_member(channel_id));

revoke all on public.voice_media_viewers from public, anon, authenticated;
grant select on public.voice_media_viewers to authenticated;

create or replace function public.voice_media_viewer_start(
  p_channel uuid, p_target_user uuid, p_session uuid, p_kind text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_session is null or p_target_user is null or p_target_user = uid then
    raise exception 'invalid_voice_viewer';
  end if;
  if p_kind not in ('camera', 'screen') then raise exception 'invalid_media_kind'; end if;

  if not exists (
    select 1 from public.voice_members v
    where v.channel_id = p_channel and v.user_id = uid
      and v.session_id = p_session and v.seen_at >= now() - interval '45 seconds'
  ) then raise exception 'voice_session_replaced'; end if;

  if not exists (
    select 1 from public.voice_members v
    where v.channel_id = p_channel and v.user_id = p_target_user
      and v.seen_at >= now() - interval '45 seconds'
      and v.video = true
      and ((p_kind = 'screen' and v.screen = true) or (p_kind = 'camera' and v.screen = false))
  ) then raise exception 'media_not_live'; end if;

  insert into public.voice_media_viewers
    (channel_id, viewer_user_id, viewer_session_id, target_user_id, media_kind, seen_at)
  values (p_channel, uid, p_session, p_target_user, p_kind, now())
  on conflict (viewer_user_id, viewer_session_id, target_user_id)
  do update set channel_id = excluded.channel_id, media_kind = excluded.media_kind, seen_at = now();
end;
$function$;

create or replace function public.voice_media_viewer_ping(p_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  update public.voice_media_viewers w
     set seen_at = now()
   where w.viewer_user_id = uid and w.viewer_session_id = p_session
     and exists (
       select 1 from public.voice_members v
       where v.channel_id = w.channel_id and v.user_id = uid
         and v.session_id = p_session and v.seen_at >= now() - interval '45 seconds'
     )
     and exists (
       select 1 from public.voice_members target
       where target.channel_id = w.channel_id and target.user_id = w.target_user_id
         and target.seen_at >= now() - interval '45 seconds' and target.video = true
         and ((w.media_kind = 'screen' and target.screen = true) or (w.media_kind = 'camera' and target.screen = false))
     );
  delete from public.voice_media_viewers w
   where w.viewer_user_id = uid and w.viewer_session_id = p_session
     and (w.seen_at < now() - interval '45 seconds'
       or not exists (
         select 1 from public.voice_members v
         where v.channel_id = w.channel_id and v.user_id = uid
           and v.session_id = p_session and v.seen_at >= now() - interval '45 seconds'
       )
       or not exists (
         select 1 from public.voice_members target
         where target.channel_id = w.channel_id and target.user_id = w.target_user_id
           and target.seen_at >= now() - interval '45 seconds' and target.video = true
           and ((w.media_kind = 'screen' and target.screen = true) or (w.media_kind = 'camera' and target.screen = false))
       ));
end;
$function$;

create or replace function public.voice_media_viewer_end(p_session uuid)
returns void
language sql
security definer
set search_path = ''
as $function$
  delete from public.voice_media_viewers
   where viewer_user_id = (select auth.uid())
     and viewer_session_id = p_session;
$function$;

revoke all on function public.voice_media_viewer_start(uuid, uuid, uuid, text) from public, anon;
revoke all on function public.voice_media_viewer_ping(uuid) from public, anon;
revoke all on function public.voice_media_viewer_end(uuid) from public, anon;
grant execute on function public.voice_media_viewer_start(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.voice_media_viewer_ping(uuid) to authenticated;
grant execute on function public.voice_media_viewer_end(uuid) to authenticated;

-- Stream viewer changes to server members so the live badge updates without polling.
do $publication$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename = 'voice_media_viewers'
     ) then
    alter publication supabase_realtime add table public.voice_media_viewers;
  end if;
end
$publication$;
