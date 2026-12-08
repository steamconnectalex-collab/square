-- Integration test for voice_members RLS: only authenticated members of the
-- same server may see active participants in voice channels.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
end $$;

create schema if not exists auth;
create schema if not exists private;
do $role$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $role$;
create or replace function private.assert_aal2() returns void language plpgsql as $func$ begin return; end $func$;
create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
grant usage on schema private to authenticated;

drop table if exists public.voice_members cascade;
drop table if exists public.server_members cascade;
drop table if exists public.channels cascade;
create table public.channels(id uuid primary key, server_id uuid not null, kind text not null);
create table public.server_members(server_id uuid not null, user_id uuid not null, primary key(server_id,user_id));
create table public.voice_members(channel_id uuid not null, user_id uuid not null, seen_at timestamptz not null default now(), muted boolean default false, deafened boolean default false, video boolean default false, screen boolean default false, primary key(channel_id,user_id));
grant select on public.voice_members to authenticated;
alter table public.voice_members enable row level security;

insert into public.channels(id,server_id,kind) values
 ('33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','voice'),
 ('44444444-4444-4444-8444-444444444444','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','voice'),
 ('55555555-5555-4555-8555-555555555555','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','text');
insert into public.server_members(server_id,user_id) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222');
insert into public.voice_members(channel_id,user_id) values
 ('33333333-3333-4333-8333-333333333333','99999999-9999-4999-8999-999999999999'),
 ('44444444-4444-4444-8444-444444444444','88888888-8888-4888-8888-888888888888'),
 ('55555555-5555-4555-8555-555555555555','77777777-7777-4777-8777-777777777777');

\ir ../supabase/migrations/20261208000913_voice_roster_server_visibility.sql
\ir ../supabase/migrations/20261207233000_voice_single_active_session.sql
\ir ../supabase/migrations/20261208013000_voice_media_viewers.sql

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$
declare n integer;
begin
  select count(*) into n from public.voice_members;
  if n <> 1 then raise exception 'server member should see exactly its own server voice roster, got %', n; end if;
  if exists (select 1 from public.voice_members where channel_id='44444444-4444-4444-8444-444444444444') then raise exception 'server member can see another server roster'; end if;
  if exists (select 1 from public.voice_members where channel_id='55555555-5555-4555-8555-555555555555') then raise exception 'voice roster policy exposed text channel row'; end if;
end $$;
reset role;
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
do $$
declare n integer;
begin
  select count(*) into n from public.voice_members;
  if n <> 1 then raise exception 'second server member should see only its own server roster, got %', n; end if;
end $$;
reset role;
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','66666666-6666-4666-8666-666666666666',true);
do $$
declare n integer;
begin
  select count(*) into n from public.voice_members;
  if n <> 0 then raise exception 'non-member must not see voice rosters, got %', n; end if;
end $$;
reset role;
commit;

do $$
begin
  if has_function_privilege('anon','private.is_voice_channel_member(uuid)','EXECUTE') then
    raise exception 'anon must not execute the private voice membership helper';
  end if;
end $$;

select 'voice roster RLS integration: OK' as result;

-- Two devices for one account: the newest session wins, and the old device
-- cannot refresh or remove the new device's row.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select public.voice_join_session(
  '33333333-3333-4333-8333-333333333333',
  'aaaaaaaa-0000-4000-8000-000000000001'
);
select public.voice_join_session(
  '33333333-3333-4333-8333-333333333333',
  'bbbbbbbb-0000-4000-8000-000000000002'
);
do $$
declare current_session uuid;
begin
  select session_id into current_session from public.voice_members
   where channel_id='33333333-3333-4333-8333-333333333333'
     and user_id='11111111-1111-4111-8111-111111111111';
  if current_session is distinct from 'bbbbbbbb-0000-4000-8000-000000000002'::uuid then
    raise exception 'new device must replace the previous voice session';
  end if;
  begin
    perform public.voice_ping_session('33333333-3333-4333-8333-333333333333','aaaaaaaa-0000-4000-8000-000000000001');
    raise exception 'stale device heartbeat should fail';
  exception when others then
    if sqlerrm <> 'voice_session_replaced' then raise; end if;
  end;
  perform public.voice_leave_session('aaaaaaaa-0000-4000-8000-000000000001');
  if not exists (select 1 from public.voice_members where session_id='bbbbbbbb-0000-4000-8000-000000000002') then
    raise exception 'old device leave must not remove the active device';
  end if;
  perform public.voice_ping_session('33333333-3333-4333-8333-333333333333','bbbbbbbb-0000-4000-8000-000000000002');
end $$;
reset role;
commit;

select 'voice single active session integration: OK' as result;

-- Viewers must be authenticated, active members of the same voice room.
insert into public.server_members(server_id,user_id)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','99999999-9999-4999-8999-999999999999')
on conflict do nothing;
update public.voice_members
   set video = true, screen = true
 where channel_id='33333333-3333-4333-8333-333333333333'
   and user_id='99999999-9999-4999-8999-999999999999';

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','99999999-9999-4999-8999-999999999999',true);
select public.voice_join_session(
 '33333333-3333-4333-8333-333333333333',
 'cccccccc-0000-4000-8000-000000000003'
);
select public.voice_set_state_session(
 'cccccccc-0000-4000-8000-000000000003', false, false, true, true
);
reset role;
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select public.voice_join_session(
 '33333333-3333-4333-8333-333333333333',
 'dddddddd-0000-4000-8000-000000000004'
);
select public.voice_media_viewer_start(
 '33333333-3333-4333-8333-333333333333',
 '99999999-9999-4999-8999-999999999999',
 'dddddddd-0000-4000-8000-000000000004',
 'screen'
);
do $$
declare n integer;
begin
 select count(*) into n from public.voice_media_viewers
  where target_user_id='99999999-9999-4999-8999-999999999999'
    and media_kind='screen';
 if n <> 1 then raise exception 'active in-room viewer must be counted exactly once, got %', n; end if;
 perform public.voice_media_viewer_ping('dddddddd-0000-4000-8000-000000000004');
 perform public.voice_media_viewer_end('dddddddd-0000-4000-8000-000000000004');
 if exists (select 1 from public.voice_media_viewers where viewer_user_id='11111111-1111-4111-8111-111111111111') then
   raise exception 'viewer leaving must remove its live view count';
 end if;
end $$;
reset role;
commit;

do $$
begin
 if has_function_privilege('anon','public.voice_media_viewer_start(uuid,uuid,uuid,text)','EXECUTE')
    or has_function_privilege('anon','public.voice_media_viewer_ping(uuid)','EXECUTE')
    or has_function_privilege('anon','public.voice_media_viewer_end(uuid)','EXECUTE') then
   raise exception 'anonymous users must not call live viewer RPCs';
 end if;
end $$;
select 'voice live viewer count integration: OK' as result;
