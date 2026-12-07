-- Integration test for voice_members RLS: only authenticated members of the
-- same server may see active participants in voice channels.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
end $$;

create schema if not exists auth;
create schema if not exists private;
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

\ir ../supabase/migrations/20261207230000_voice_roster_server_visibility.sql

do $$
declare n integer;
begin
  perform set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  execute 'set local role authenticated';
  select count(*) into n from public.voice_members;
  if n <> 1 then raise exception 'server member should see exactly its own server voice roster, got %', n; end if;
  if exists (select 1 from public.voice_members where channel_id='44444444-4444-4444-8444-444444444444') then raise exception 'server member can see another server roster'; end if;
  if exists (select 1 from public.voice_members where channel_id='55555555-5555-4555-8555-555555555555') then raise exception 'voice roster policy exposed text channel row'; end if;
end $$;
reset role;

do $$
declare n integer;
begin
  perform set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
  execute 'set local role authenticated';
  select count(*) into n from public.voice_members;
  if n <> 1 then raise exception 'second server member should see only its own server roster, got %', n; end if;
end $$;
reset role;

do $$
declare n integer;
begin
  perform set_config('request.jwt.claim.sub','66666666-6666-4666-8666-666666666666',true);
  execute 'set local role authenticated';
  select count(*) into n from public.voice_members;
  if n <> 0 then raise exception 'non-member must not see voice rosters, got %', n; end if;
end $$;
reset role;

do $$
begin
  if has_function_privilege('anon','private.is_voice_channel_member(uuid)','EXECUTE') then
    raise exception 'anon must not execute the private voice membership helper';
  end if;
end $$;

select 'voice roster RLS integration: OK' as result;
