-- Keep one authoritative voice-media session per account across browsers and devices.
alter table public.voice_members
  add column if not exists session_id uuid;

update public.voice_members
   set session_id = gen_random_uuid()
 where session_id is null;

alter table public.voice_members
  alter column session_id set default gen_random_uuid(),
  alter column session_id set not null;

create or replace function private.aal2_impl__voice_join_session(p_channel uuid, p_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_session is null then raise exception 'invalid_voice_session'; end if;
  if not exists (
    select 1 from public.channels c
    join public.server_members m on m.server_id = c.server_id
    where c.id = p_channel and c.kind = 'voice' and m.user_id = uid
  ) then raise exception 'not_member'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:voice:user:' || uid::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:voice:channel:' || p_channel::text, 0));

  delete from public.voice_members where channel_id = p_channel and seen_at < now() - interval '45 seconds';
  delete from public.voice_members where user_id = uid and channel_id <> p_channel;
  select count(*) into n from public.voice_members where channel_id = p_channel and user_id <> uid;
  if n >= 10 then raise exception 'voice_full'; end if;

  insert into public.voice_members (channel_id, user_id, session_id, seen_at, muted, deafened, video, screen)
  values (p_channel, uid, p_session, now(), false, false, false, false)
  on conflict (channel_id, user_id) do update
    set session_id = excluded.session_id, seen_at = now(),
        muted = false, deafened = false, video = false, screen = false;
end;
$function$;

create or replace function private.aal2_impl__voice_ping_session(p_channel uuid, p_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  update public.voice_members
     set seen_at = now()
   where channel_id = p_channel and user_id = uid and session_id = p_session;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'voice_session_replaced'; end if;
end;
$function$;

create or replace function private.aal2_impl__voice_set_state_session(
  p_session uuid, p_muted boolean, p_deafened boolean, p_video boolean, p_screen boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  update public.voice_members
     set muted = coalesce(p_muted, false) or coalesce(p_deafened, false),
         deafened = coalesce(p_deafened, false),
         video = coalesce(p_video, false),
         screen = coalesce(p_screen, false),
         seen_at = now()
   where user_id = uid and session_id = p_session;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'voice_session_replaced'; end if;
end;
$function$;

create or replace function private.aal2_impl__voice_leave_session(p_session uuid)
returns void
language sql
security definer
set search_path = ''
as $function$
  delete from public.voice_members
   where user_id = (select auth.uid()) and session_id = p_session;
$function$;

create or replace function public.voice_join_session(p_channel uuid, p_session uuid)
returns void language plpgsql security definer set search_path = ''
as $function$ begin perform private.assert_aal2(); perform private.aal2_impl__voice_join_session($1, $2); return; end $function$;

create or replace function public.voice_ping_session(p_channel uuid, p_session uuid)
returns void language plpgsql security definer set search_path = ''
as $function$ begin perform private.assert_aal2(); perform private.aal2_impl__voice_ping_session($1, $2); return; end $function$;

create or replace function public.voice_set_state_session(p_session uuid, p_muted boolean, p_deafened boolean, p_video boolean, p_screen boolean)
returns void language plpgsql security definer set search_path = ''
as $function$ begin perform private.assert_aal2(); perform private.aal2_impl__voice_set_state_session($1, $2, $3, $4, $5); return; end $function$;

create or replace function public.voice_leave_session(p_session uuid)
returns void language plpgsql security definer set search_path = ''
as $function$ begin perform private.assert_aal2(); perform private.aal2_impl__voice_leave_session($1); return; end $function$;

revoke all on function private.aal2_impl__voice_join_session(uuid, uuid) from public, anon, authenticated;
revoke all on function private.aal2_impl__voice_ping_session(uuid, uuid) from public, anon, authenticated;
revoke all on function private.aal2_impl__voice_set_state_session(uuid, boolean, boolean, boolean, boolean) from public, anon, authenticated;
revoke all on function private.aal2_impl__voice_leave_session(uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__voice_join_session(uuid, uuid) to service_role;
grant execute on function private.aal2_impl__voice_ping_session(uuid, uuid) to service_role;
grant execute on function private.aal2_impl__voice_set_state_session(uuid, boolean, boolean, boolean, boolean) to service_role;
grant execute on function private.aal2_impl__voice_leave_session(uuid) to service_role;

revoke all on function public.voice_join_session(uuid, uuid) from public, anon;
revoke all on function public.voice_ping_session(uuid, uuid) from public, anon;
revoke all on function public.voice_set_state_session(uuid, boolean, boolean, boolean, boolean) from public, anon;
revoke all on function public.voice_leave_session(uuid) from public, anon;
grant execute on function public.voice_join_session(uuid, uuid) to authenticated;
grant execute on function public.voice_ping_session(uuid, uuid) to authenticated;
grant execute on function public.voice_set_state_session(uuid, boolean, boolean, boolean, boolean) to authenticated;
grant execute on function public.voice_leave_session(uuid) to authenticated;
