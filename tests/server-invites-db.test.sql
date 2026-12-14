\set ON_ERROR_STOP on
begin;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;

create schema if not exists auth;
create schema if not exists private;
create schema if not exists extensions;
create schema if not exists storage;
create extension if not exists pgcrypto with schema extensions;

create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets(id),
  name text not null
);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant insert, select, delete on storage.objects to authenticated;
create or replace function storage.foldername(name text)
returns text[] language plpgsql immutable
as $storage$
declare parts text[];
begin
  parts := string_to_array(trim(both '/' from name), '/');
  if cardinality(parts) <= 1 then return '{}'::text[]; end if;
  return parts[1:cardinality(parts)-1];
end;
$storage$;

-- The shared family-db job runs first and voice-roster tests may leave
-- public fixtures behind; isolate this migration test in a clean public schema.
drop table if exists public.server_member_roles cascade;
drop table if exists public.server_roles cascade;
drop table if exists public.server_bans cascade;
drop table if exists public.server_audit_logs cascade;
drop table if exists public.messages cascade;
drop table if exists public.event_interest cascade;
drop table if exists public.server_events cascade;
drop table if exists public.server_categories cascade;
drop table if exists public.voice_members cascade;
drop table if exists public.server_invites cascade;
drop table if exists public.server_members cascade;
drop table if exists public.channels cascade;
drop table if exists public.servers cascade;

create table if not exists auth.users (id uuid primary key);
alter table auth.users add column if not exists created_at timestamptz, add column if not exists email_confirmed_at timestamptz;
create table if not exists public.profiles (id uuid primary key, username text, display_name text);
create or replace function auth.uid()
returns uuid language sql stable
as $authuid$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $authuid$;
create or replace function auth.jwt()
returns jsonb language sql stable
as $authjwt$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $authjwt$;
create or replace function private.assert_aal2()
returns void language plpgsql as $$ begin return; end $$;
create or replace function private.is_dm_member(p_channel uuid)
returns boolean language sql stable as $$ select false $$;
create or replace function private.is_channel_owner(p_channel uuid)
returns boolean language sql stable as $$ select false $$;
create or replace function private.dm_allowed(p_user uuid, p_other uuid)
returns boolean language sql stable as $$ select false $$;
create or replace function private.aal2_impl__voice_join_session(p_channel uuid, p_session uuid)
returns void language plpgsql as $$
begin
  insert into public.voice_members(channel_id, user_id, session_id)
  values (p_channel, (select auth.uid()), p_session);
end $$;
create or replace function private.aal2_impl__voice_ping_session(p_channel uuid, p_session uuid)
returns void language plpgsql as $$ begin return; end $$;
create or replace function private.aal2_impl__voice_set_state_session(p_session uuid, p_muted boolean, p_deafened boolean, p_video boolean, p_screen boolean)
returns void language plpgsql as $$
begin
  update public.voice_members
  set muted = coalesce(p_muted, false) or coalesce(p_deafened, false),
      deafened = coalesce(p_deafened, false),
      video = coalesce(p_video, false),
      screen = coalesce(p_screen, false)
  where session_id = p_session and user_id = (select auth.uid());
end $$;
create or replace function public.is_server_member(p_server uuid)
returns boolean language sql stable as $$ select true $$;
create or replace function public.create_channel(p_server uuid, p_name text, p_kind text)
returns uuid language plpgsql as $$
declare cid uuid;
begin
  insert into public.channels(server_id,name,kind) values (p_server,p_name,p_kind) returning id into cid;
  return cid;
end $$;

create table public.servers (
  id uuid primary key,
  name text not null,
  owner_id uuid not null,
  is_public boolean not null default false
);
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id),
  name text not null,
  kind text not null,
  position integer not null default 0
);
create table public.server_events (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id),
  creator_id uuid not null,
  title text not null,
  description text not null default '',
  place text not null default '',
  starts_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table public.event_interest (
  event_id uuid not null references public.server_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (event_id, user_id)
);
create table public.server_members (
  server_id uuid not null references public.servers(id),
  user_id uuid not null,
  role text not null default 'member',
  primary key (server_id, user_id)
);
create table public.server_invites (
  created_at timestamptz not null default now(),
  code text primary key,
  server_id uuid not null references public.servers(id),
  created_by uuid not null,
  expires_at timestamptz not null default now() + interval '7 days',
  max_uses integer not null default 50,
  uses integer not null default 0
);
create table public.voice_members (
  channel_id uuid not null references public.channels(id),
  user_id uuid not null,
  session_id uuid not null,
  seen_at timestamptz not null default now(),
  muted boolean not null default false,
  deafened boolean not null default false,
  video boolean not null default false,
  screen boolean not null default false
);
create table public.dm_members (
  channel_id uuid not null,
  user_id uuid not null,
  state text not null default 'active'
);
grant select on public.voice_members to authenticated;
create table public.messages (
  id bigint generated always as identity primary key,
  channel_id uuid not null,
  author_id uuid not null default auth.uid(),
  content text not null,
  attachment_path text,
  thread_of bigint references public.messages(id),
  created_at timestamptz not null default now()
);

grant select on public.channels, public.messages to authenticated;
grant insert (channel_id, content) on public.messages to authenticated;

insert into auth.users(id) values
 ('11111111-1111-4111-8111-111111111111'),
 ('22222222-2222-4222-8222-222222222222'),
 ('33333333-3333-4333-8333-333333333333'),
 ('44444444-4444-4444-8444-444444444444')
on conflict (id) do nothing;

\ir ../supabase/migrations/20261119060633_limite_e_banimentos.sql
\ir ../supabase/migrations/20261208030000_configurable_server_invites.sql
\ir ../supabase/migrations/20261208040000_temporary_server_membership_cleanup.sql
\ir ../supabase/migrations/20261208050000_server_categories_and_settings.sql
\ir ../supabase/migrations/20261208060000_cleanup_stale_temporary_memberships.sql
\ir ../supabase/migrations/20261208080000_server_general_settings.sql
\ir ../supabase/migrations/20261208090000_server_roles_permissions.sql
\ir ../supabase/migrations/20261208100000_channel_category_permissions.sql
\ir ../supabase/migrations/20261208130000_complete_server_settings.sql
\ir ../supabase/migrations/20261208160000_server_audit_log.sql
-- The production profile API exposes these display fields to authenticated members.
grant select (id, username, display_name) on public.profiles to authenticated;

insert into public.servers(id,name,owner_id) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Teste', '11111111-1111-4111-8111-111111111111'),
 ('abababab-abab-4bab-8bab-abababababab', 'Servidor descartável', '11111111-1111-4111-8111-111111111111');
insert into public.channels(id,server_id,name,kind) values
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Geral', 'voice'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'chat', 'text');
insert into public.server_members (server_id, user_id, role)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'owner');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

select public.update_server_settings(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Servidor atualizado',
  'Descrição da comunidade para o teste.',
  true
);

create temporary table category_result(id uuid);
insert into category_result select public.create_server_category('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Backups');
select public.create_channel(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Canal agrupado',
  'text',
  (select id from category_result)
);

create temporary table generated_invite(code text);
insert into generated_invite
select public.create_invite(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  6,
  1,
  true
);

create temporary table unlimited_invite(code text);
insert into unlimited_invite
select public.create_invite('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, null, null, false);


reset role;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
insert into public.server_events(server_id,creator_id,title,description,place,starts_at)
values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '11111111-1111-4111-8111-111111111111',
  'Evento de auditoria',
  'Evento de teste',
  'Canal Geral',
  now() + interval '2 days'
);
set local role authenticated;
do $audit_event_setup$
begin
  if not exists (
    select 1 from public.server_audit_logs
    where server_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and actor_id='11111111-1111-4111-8111-111111111111'
      and action='event.created'
  ) then raise exception 'audit_event_creation_not_recorded'; end if;
end
$audit_event_setup$;

reset role;
do $$
begin
  if (select description from public.servers where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 'Descrição da comunidade para o teste.'
     or not (select is_public from public.servers where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'server_general_settings_not_saved';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$
begin
  begin
    perform public.delete_server('abababab-abab-4bab-8bab-abababababab', 'Nome incorreto');
    raise exception 'delete_confirmation_should_fail';
  exception when others then
    if sqlerrm <> 'server_name_confirmation_mismatch' then raise; end if;
  end;
end $$;
select public.delete_server('abababab-abab-4bab-8bab-abababababab', 'Servidor descartável');
reset role;
do $audit_server_deleted$
begin
  if not exists (
    select 1 from public.server_audit_logs
    where server_id='abababab-abab-4bab-8bab-abababababab'
      and action='server.deleted'
      and target_label='Servidor descartável'
  ) then raise exception 'audit_server_deletion_not_recorded'; end if;
end
$audit_server_deleted$;
do $$
begin
  if exists(select 1 from public.servers where id = 'abababab-abab-4bab-8bab-abababababab') then
    raise exception 'server_delete_rpc_did_not_delete_confirmed_server';
  end if;
end $$;

do $$
declare c text;
begin
  if (select name from public.servers where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') <> 'Servidor atualizado' then
    raise exception 'server_settings_not_saved';
  end if;
  if not exists (
    select 1 from public.channels
    where server_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and name = 'Canal agrupado'
      and category_id = (select id from category_result)
  ) then raise exception 'channel_category_not_saved'; end if;
end $$;

do $$
declare c text;
begin
  select code into c from generated_invite;
  if c !~ '^[A-Za-z0-9]{9}$' then raise exception 'generated_code_must_be_9_base62_chars'; end if;
  if not exists (
    select 1 from public.server_invites
    where code = c and max_uses = 1 and temporary_membership
      and expires_at > now() and expires_at <= now() + interval '7 hours'
      and voice_channel_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ) then raise exception 'invite_configuration_not_persisted'; end if;
  if not exists (
    select 1 from public.server_invites
    where code = (select code from unlimited_invite)
      and expires_at is null and max_uses is null
  ) then raise exception 'unlimited_invite_configuration_not_persisted'; end if;
end $$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);

create temporary table joined as
select public.join_server_with_invite((select code from generated_invite)) as result;

reset role;
do $$
declare j jsonb;
begin
  select result into j from joined;
  if j->>'server_id' <> 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
     or j->>'voice_channel_id' <> 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
     or j->>'temporary_membership' <> 'true' then
    raise exception 'invite_join_metadata_incorrect';
  end if;
  if not exists (
    select 1 from public.server_members
    where server_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and user_id = '22222222-2222-4222-8222-222222222222'
      and temporary_membership
  ) then raise exception 'temporary_membership_not_recorded'; end if;
end $$;

insert into public.voice_members(channel_id,user_id,session_id)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd');

set local role authenticated;
select public.voice_leave_session('dddddddd-dddd-4ddd-8ddd-dddddddddddd', true);

reset role;
do $$
begin
  if exists (
    select 1 from public.server_members
    where server_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and user_id = '22222222-2222-4222-8222-222222222222'
  ) then raise exception 'temporary_membership_not_removed_on_voice_leave'; end if;
end $$;

-- Simulate an unexpected browser/network disconnect: heartbeat is stale,
-- and a server member's cleanup call removes only that temporary membership.
insert into public.server_members(server_id,user_id,role,temporary_membership)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','member',true)
on conflict (server_id,user_id) do update set temporary_membership = true;
insert into public.voice_members(channel_id,user_id,session_id,seen_at)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',now() - interval '2 minutes');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select public.cleanup_stale_temporary_memberships('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
reset role;

do $$
begin
  if exists (
    select 1 from public.server_members
    where server_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and user_id = '22222222-2222-4222-8222-222222222222'
  ) then raise exception 'stale_temporary_membership_not_removed'; end if;
end $$;

-- Role hierarchy and permission enforcement.
insert into public.server_members(server_id,user_id,role,temporary_membership)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','member',false),
       ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-3333-4333-8333-333333333333','member',false),
       ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','44444444-4444-4444-8444-444444444444','member',false)
on conflict do nothing;

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

create temporary table admin_role(id uuid);
insert into admin_role
select public.create_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Administradores',
  '#D6A84B',
  array['manage_roles','manage_channels','kick_members','ban_members','manage_events']::text[]
);
select public.assign_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '22222222-2222-4222-8222-222222222222',
  (select id from admin_role),
  true
);

reset role;
do $$
begin
  if not exists (
    select 1 from public.server_roles
    where server_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and is_default and name = '@everyone'
  ) then raise exception 'everyone_role_missing'; end if;
  if not exists (
    select 1 from public.server_member_roles
    where server_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and user_id = '22222222-2222-4222-8222-222222222222'
      and role_id = (select id from admin_role)
  ) then raise exception 'admin_role_assignment_missing'; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);

do $$
begin
  if not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','manage_roles')
     or not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','manage_channels')
     or not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','ban_members') then
    raise exception 'assigned_role_permissions_not_effective';
  end if;
  begin
    perform public.create_server_role(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Escalada','#FFFFFF',array['manage_server']::text[]
    );
    raise exception 'role_permission_escalation_should_fail';
  exception when others then
    if sqlerrm <> 'role_permission_escalation' then raise; end if;
  end;
end $$;

create temporary table moderator_role(id uuid);
insert into moderator_role
select public.create_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Moderadores',
  '#5D9BCB',
  array['manage_channels']::text[]
);

select public.assign_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '33333333-3333-4333-8333-333333333333',
  (select id from moderator_role),
  true
);

do $$
begin
  begin
    perform public.assign_server_role(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      '33333333-3333-4333-8333-333333333333',
      (select id from admin_role),
      true
    );
    raise exception 'higher_role_assignment_should_fail';
  exception when others then
    if sqlerrm <> 'role_hierarchy_violation' then raise; end if;
  end;
end $$;

-- The moderator may manage channels, but cannot administer roles.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
do $$
begin
  if not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','manage_channels')
     or public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','manage_roles') then
    raise exception 'moderator_permission_set_incorrect';
  end if;
  begin
    perform public.create_server_role(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Não permitido','#FFFFFF',array[]::text[]
    );
    raise exception 'non_manager_role_creation_should_fail';
  exception when others then
    if sqlerrm <> 'missing_permission:manage_roles' then raise; end if;
  end;
end $$;

-- A manager may not edit/delete a lower role if it is also assigned to a higher-ranked member.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
create temporary table higher_holder_roles(low_role uuid, high_role uuid);
insert into higher_holder_roles
select public.create_server_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Cargo inferior','#557799',array[]::text[]),
       public.create_server_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Cargo superior','#775599',array[]::text[]);
select public.update_server_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',(select low_role from higher_holder_roles),'Cargo inferior','#557799',90,array[]::text[]);
select public.update_server_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',(select high_role from higher_holder_roles),'Cargo superior','#775599',200,array[]::text[]);
select public.assign_server_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','44444444-4444-4444-8444-444444444444',(select low_role from higher_holder_roles),true);
select public.assign_server_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','44444444-4444-4444-8444-444444444444',(select high_role from higher_holder_roles),true);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $$
begin
  begin
    perform public.update_server_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',(select low_role from higher_holder_roles),'Cargo editado','#557799',80,array[]::text[]);
    raise exception 'higher_holder_role_edit_should_fail';
  exception when others then
    if sqlerrm <> 'role_hierarchy_violation' then raise; end if;
  end;
  begin
    perform public.delete_server_role('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',(select low_role from higher_holder_roles));
    raise exception 'higher_holder_role_delete_should_fail';
  exception when others then
    if sqlerrm <> 'role_hierarchy_violation' then raise; end if;
  end;
end $$;

select public.create_server_category('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Categoria do Moderador');

select public.ban_member(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '33333333-3333-4333-8333-333333333333'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
do $$
begin
  begin
    perform public.join_server_with_invite((select code from unlimited_invite));
    raise exception 'banned_member_should_not_join_with_existing_invite';
  exception when others then
    if sqlerrm <> 'banned' then raise; end if;
  end;
end $$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select public.unban_member(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '33333333-3333-4333-8333-333333333333'
);

reset role;
do $$
begin
  if exists (
    select 1 from public.server_members
    where server_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and user_id = '33333333-3333-4333-8333-333333333333'
  ) then raise exception 'ban_member_did_not_remove_member'; end if;
  if exists (
    select 1 from public.server_bans
    where server_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and user_id = '33333333-3333-4333-8333-333333333333'
  ) then raise exception 'unban_member_did_not_remove_ban'; end if;
end $$;

-- Per-category and per-channel overrides: RLS, inheritance and voice admission.
insert into public.server_members(server_id,user_id,role)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','44444444-4444-4444-8444-444444444444','member')
on conflict do nothing;

create temporary table restricted_voice(id uuid);
grant select on restricted_voice to authenticated;
insert into restricted_voice
select public.create_channel(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Voz restrita',
  'voice',
  (select id from category_result)
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
create temporary table permission_role(id uuid);
insert into permission_role
select public.create_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Leitores',
  '#438BCE',
  array[]::text[]
);
select public.assign_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '44444444-4444-4444-8444-444444444444',
  (select id from permission_role),
  true
);
select public.set_channel_permission_override(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'category',
  (select id from category_result),
  'everyone',
  null,
  array[]::text[],
  array['view_channel','send_messages','connect','speak']::text[]
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
do $$
begin
  if exists (select 1 from public.channels where name = 'Canal agrupado') then
    raise exception 'category_view_deny_should_hide_child_channel';
  end if;
  if exists (select 1 from public.server_categories where id = (select id from category_result)) then
    raise exception 'category_view_deny_should_hide_empty_category';
  end if;
end $$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select public.set_channel_permission_override(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'category',
  (select id from category_result),
  'role',
  (select id from permission_role),
  array['view_channel']::text[],
  array[]::text[]
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
do $$
begin
  if not exists (select 1 from public.channels where name = 'Canal agrupado') then
    raise exception 'role_allow_should_override_everyone_deny';
  end if;
  if not exists (select 1 from public.server_categories where id = (select id from category_result)) then
    raise exception 'category_should_be_visible_when_child_channel_is_allowed';
  end if;
  begin
    insert into public.messages(channel_id, content)
    values ((select id from channels where name = 'Canal agrupado'), 'bloqueada');
    raise exception 'category_send_deny_should_block_message';
  exception when insufficient_privilege then
    null;
  end;
end $$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select public.set_channel_permission_override(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'channel',
  (select id from channels where name = 'Canal agrupado'),
  'member',
  '44444444-4444-4444-8444-444444444444',
  array['send_messages']::text[],
  array[]::text[]
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
insert into public.messages(channel_id, content)
values ((select id from channels where name = 'Canal agrupado'), 'permitida');
do $$
begin
  if (select count(*) from public.messages where content = 'permitida') <> 1 then
    raise exception 'channel_allow_should_restore_send_messages';
  end if;
end $$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select public.set_channel_permission_override(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'channel',
  (select id from channels where name = 'Canal agrupado'),
  'member',
  '44444444-4444-4444-8444-444444444444',
  array[]::text[],
  array['view_channel']::text[]
);
select public.set_channel_permission_override(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'channel',
  (select id from restricted_voice),
  'member',
  '44444444-4444-4444-8444-444444444444',
  array['view_channel']::text[],
  array[]::text[]
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
do $$
begin
  if exists (select 1 from public.channels where name = 'Canal agrupado') then
    raise exception 'channel_member_deny_should_override_category_role_allow';
  end if;
  if public.can_speak_in_channel((select id from restricted_voice)) then
    raise exception 'category_speak_deny_should_block_microphone';
  end if;
  begin
    perform public.voice_join_session(
      (select id from restricted_voice),
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
    );
    raise exception 'category_connect_deny_should_block_voice';
  exception when others then
    if sqlerrm not like 'missing_channel_permission:connect%' then raise; end if;
  end;
end $$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select public.set_channel_permission_override(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'channel',
  (select id from channels where name = 'Canal agrupado'),
  'member',
  '44444444-4444-4444-8444-444444444444',
  array['view_channel']::text[],
  array[]::text[]
);
select public.set_channel_permission_override(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'channel',
  (select id from restricted_voice),
  'member',
  '44444444-4444-4444-8444-444444444444',
  array['view_channel','connect']::text[],
  array[]::text[]
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
do $$
begin
  if not exists (select 1 from public.channels where name = 'Canal agrupado') then
    raise exception 'channel_member_allow_should_override_category_deny';
  end if;
  perform public.voice_join_session(
    (select id from restricted_voice),
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  );
  if public.can_speak_in_channel((select id from restricted_voice)) then
    raise exception 'category_speak_deny_should_block_microphone';
  end if;
  perform public.voice_set_state_session(
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    false, false, false, false
  );
  if not (select muted from public.voice_members where session_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee') then
    raise exception 'voice_state_must_be_forced_muted_without_speak';
  end if;
end $$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select public.set_channel_permission_override(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'channel',
  (select id from restricted_voice),
  'member',
  '44444444-4444-4444-8444-444444444444',
  array['view_channel','connect','speak']::text[],
  array[]::text[]
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
do $$
begin
  if not public.can_speak_in_channel((select id from restricted_voice)) then
    raise exception 'channel_speak_allow_should_override_category_deny';
  end if;
  perform public.voice_set_state_session(
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    false, false, false, false
  );
  if (select muted from public.voice_members where session_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee') then
    raise exception 'voice_state_should_allow_unmute_with_speak';
  end if;
end $$;


-- Complete server profile, storage references, styled roles, admin semantics and safe reordering.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);

insert into storage.objects(bucket_id, name) values
  ('server-assets','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/11111111-1111-4111-8111-111111111111/icon-test.png'),
  ('server-assets','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/11111111-1111-4111-8111-111111111111/banner-test.png');

select public.update_server_profile(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Shiqi Personalizado',
  'Uma comunidade com perfil completo.',
  true,
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/11111111-1111-4111-8111-111111111111/icon-test.png',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/11111111-1111-4111-8111-111111111111/banner-test.png',
  '#6655CC',
  '#D9CDF2',
  '#7766DD',
  array['Amizade','Competitivo']::text[],
  array['Minecraft','Valorant']::text[]
);

-- Verify persisted server rows and column grants as the fixture owner, not through the client role.
reset role;
do $do$
begin
  if not exists (
    select 1 from public.servers
    where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and name='Shiqi Personalizado'
      and description='Uma comunidade com perfil completo.'
      and is_public
      and icon_path like '%/icon-test.png'
      and banner_path like '%/banner-test.png'
      and accent_color='#6655CC'
      and gradient_start='#D9CDF2'
      and gradient_end='#7766DD'
      and tags=array['Amizade','Competitivo']::text[]
      and games=array['Minecraft','Valorant']::text[]
  ) then raise exception 'server_profile_metadata_not_persisted'; end if;
  if not has_column_privilege('authenticated','public.servers','icon_path','select')
     or not has_column_privilege('authenticated','public.servers','tags','select')
     or not has_column_privilege('authenticated','public.server_roles','style','select') then
    raise exception 'server_profile_metadata_columns_not_granted_to_authenticated';
  end if;
end $do$;

set local role authenticated;
create temporary table styled_role(id uuid);
insert into styled_role
select public.create_server_role_full(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Criadores',
  '#6C55CC',
  array['manage_channels']::text[],
  'gradient',
  '⭐',
  '#D9CDF2',
  '#7766DD'
);
select public.update_server_role_full(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  (select id from styled_role),
  'Criadores VIP',
  '#7755CC',
  150,
  array['manage_channels']::text[],
  'outline',
  '✨',
  '#E0D6FF',
  '#A99BE8'
);

do $do$
begin
  if not exists (
    select 1 from public.server_roles
    where id=(select id from styled_role)
      and name='Criadores VIP' and style='outline' and icon='✨'
      and gradient_start='#E0D6FF' and gradient_end='#A99BE8'
  ) then raise exception 'styled_role_metadata_not_persisted'; end if;
end $do$;

-- A role manager without the administrator permission cannot grant it.
reset role;
insert into public.server_members(server_id,user_id,role)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','33333333-3333-4333-8333-333333333333','member')
on conflict (server_id,user_id) do nothing;
set local role authenticated;
create temporary table scoped_role_manager(id uuid);
insert into scoped_role_manager
select public.create_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Gerente de cargos',
  '#4C8BC9',
  array['manage_roles']::text[]
);
select public.assign_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '33333333-3333-4333-8333-333333333333',
  (select id from scoped_role_manager),
  true
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
do $do$
begin
  if not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','manage_roles') then
    raise exception 'scoped_role_manager_permission_missing';
  end if;
  if public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','manage_server') then
    raise exception 'role_manager_must_not_gain_server_management';
  end if;
  begin
    insert into storage.objects(bucket_id, name)
    values ('server-assets','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/33333333-3333-4333-8333-333333333333/unauthorized.png');
    raise exception 'role_manager_must_not_upload_server_assets';
  exception when insufficient_privilege then
    null;
  end;
  begin
    perform public.create_server_role_full(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Admin indevido','#FFFFFF',
      array['administrator']::text[],'gradient','A','#FFFFFF','#000000'
    );
    raise exception 'administrator_escalation_should_fail';
  exception when others then
    if sqlerrm <> 'role_permission_escalation' then raise; end if;
  end;
end $do$;

-- Owner grants administrator, which must imply every present permission even through channel denies.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
create temporary table full_admin_role(id uuid);
insert into full_admin_role
select public.create_server_role_full(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Administrador global',
  '#C49A34',
  array['administrator']::text[],
  'gradient',
  '👑',
  '#F5D67B',
  '#C49A34'
);
select public.assign_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '22222222-2222-4222-8222-222222222222',
  (select id from full_admin_role),
  true
);
select public.set_channel_permission_override(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'channel',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'member',
  '22222222-2222-4222-8222-222222222222',
  array[]::text[],
  array['connect','speak']::text[]
);

reset role;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $do$
begin
  if not ('administrator' = any(private.server_user_permissions(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '22222222-2222-4222-8222-222222222222'
  ))) then raise exception 'administrator_missing_from_effective_permissions'; end if;
end $do$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $do$
begin
  if not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','administrator')
     or not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','manage_server')
     or not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','manage_invites')
     or not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','view_audit_log') then
    raise exception 'administrator_does_not_imply_all_server_permissions';
  end if;
  if not public.can_speak_in_channel('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') then
    raise exception 'administrator_must_bypass_channel_override';
  end if;
end $do$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
create temporary table role_order_before(ids uuid[]);
insert into role_order_before
select array_agg(id order by position desc, id)
from public.server_roles
where server_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and not is_default;
select public.reorder_server_roles(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  array(
    select id from public.server_roles
    where server_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and not is_default
    order by position asc, id desc
  )
);
do $do$
declare before_ids uuid[]; after_ids uuid[];
begin
  select ids into before_ids from role_order_before;
  select array_agg(id order by position desc, id) into after_ids
  from public.server_roles
  where server_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and not is_default;
  if cardinality(before_ids) < 2 or cardinality(after_ids) <> cardinality(before_ids) then
    raise exception 'role_reorder_role_count_invalid';
  end if;
  if before_ids = after_ids then
    raise exception 'role_reorder_did_not_change_persisted_order';
  end if;
end $do$;


-- Storage requires both manage_server and AAL2, including on direct API operations.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
create temporary table asset_manager_role(id uuid);
insert into asset_manager_role
select public.create_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Gerente de identidade',
  '#4C8BC9',
  array['manage_server']::text[]
);
select public.assign_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '33333333-3333-4333-8333-333333333333',
  (select id from asset_manager_role),
  true
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
select set_config('request.jwt.claims', '{"aal":"aal1"}', true);
do $do$
begin
  if not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','manage_server') then
    raise exception 'asset_manager_permission_missing';
  end if;
  begin
    insert into storage.objects(bucket_id, name)
    values ('server-assets','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/33333333-3333-4333-8333-333333333333/aal1.png');
    raise exception 'server_assets_aal1_upload_should_fail';
  exception when insufficient_privilege then
    null;
  end;
end $do$;

select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
insert into storage.objects(bucket_id, name)
values ('server-assets','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/33333333-3333-4333-8333-333333333333/aal2.png');

select set_config('request.jwt.claims', '{"aal":"aal1"}', true);
do $do$
declare affected integer;
begin
  delete from storage.objects
  where bucket_id='server-assets'
    and name='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/33333333-3333-4333-8333-333333333333/aal2.png';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'server_assets_aal1_delete_should_fail'; end if;
end $do$;

select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
delete from storage.objects
where bucket_id='server-assets'
  and name='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/33333333-3333-4333-8333-333333333333/aal2.png';

-- Only a member with manage_invites may create server invitations.
create temporary table invite_manager_role(id uuid);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
insert into invite_manager_role
select public.create_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Gerente de convites',
  '#4C8BC9',
  array['manage_invites']::text[]
);
select public.assign_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '33333333-3333-4333-8333-333333333333',
  (select id from invite_manager_role),
  true
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
do $do$
begin
  if public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','manage_invites') then
    raise exception 'ordinary_member_unexpectedly_has_manage_invites';
  end if;
  begin
    perform public.create_invite('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, 24, 20, false);
    raise exception 'invite_creation_without_permission_should_fail';
  exception when others then
    if sqlerrm <> 'missing_permission:manage_invites' then raise; end if;
  end;
end $do$;

select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
do $do$
declare invite_code text;
begin
  if not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','manage_invites') then
    raise exception 'invite_manager_permission_missing';
  end if;
  invite_code := public.create_invite('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, 24, 20, false);
  if invite_code is null or char_length(invite_code) <> 9
     or translate(invite_code, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', '') <> '' then
    raise exception 'invite_manager_could_not_create_invite';
  end if;
end $do$;

reset role;

-- Audit history is generated by database triggers and is visible only to authorized members.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

do $audit_owner$
declare
  n integer;
begin
  if not exists (
    select 1 from public.server_audit_logs
    where server_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and actor_id='11111111-1111-4111-8111-111111111111'
      and action='channel.created'
  ) then raise exception 'audit_channel_creation_not_recorded'; end if;
  if not exists (
    select 1 from public.server_audit_logs
    where server_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and actor_id='11111111-1111-4111-8111-111111111111'
      and action='invite.created'
  ) then raise exception 'audit_invite_creation_not_recorded'; end if;
  if not exists (
    select 1 from public.server_audit_logs
    where server_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and action='server.updated'
      and details ? 'changed_fields'
  ) then raise exception 'audit_server_profile_change_not_recorded'; end if;
  if exists (
    select 1 from public.server_audit_logs
    where server_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and (details ? 'code' or details::text like '%' || (select code from generated_invite limit 1) || '%')
  ) then raise exception 'audit_invite_secret_must_not_be_stored'; end if;

  select count(*) into n
  from public.list_server_audit_log(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, null, null, null, 50
  );
  if n < 3 then raise exception 'audit_owner_cannot_read_server_history'; end if;

  select count(*) into n
  from public.list_server_audit_log(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'channel', null, null, null, 50
  );
  if n < 1 then raise exception 'audit_action_filter_did_not_return_channel_events'; end if;

  if has_table_privilege('authenticated','public.server_audit_logs','insert')
     or has_table_privilege('authenticated','public.server_audit_logs','update')
     or has_table_privilege('authenticated','public.server_audit_logs','delete') then
    raise exception 'audit_table_must_be_read_only_for_clients';
  end if;
end
$audit_owner$;

-- Grant the dedicated read permission, without granting administrator or other server powers.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
create temporary table audit_reader_role(id uuid);
insert into audit_reader_role
select public.create_server_role_full(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Leitor de auditoria',
  '#5B7CDA',
  array['view_audit_log']::text[],
  'solid',
  '📋',
  '#D9CDF2',
  '#9D8CCF'
);
select public.assign_server_role(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '33333333-3333-4333-8333-333333333333',
  (select id from audit_reader_role),
  true
);

do $audit_role_capture$ begin
  if not exists (select 1 from public.server_audit_logs where server_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and action='role.created' and target_label='Leitor de auditoria') then
    raise exception 'audit_role_creation_not_recorded';
  end if;
  if not exists (select 1 from public.server_audit_logs where server_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and action='member.role_assigned' and target_id='33333333-3333-4333-8333-333333333333') then
    raise exception 'audit_role_assignment_not_recorded';
  end if;
end $audit_role_capture$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
do $audit_reader$
begin
  if not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','view_audit_log') then
    raise exception 'audit_view_permission_not_effective';
  end if;
  if not exists (
    select 1 from public.list_server_audit_log(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, null, null, null, 10
    )
  ) then raise exception 'audit_reader_cannot_query_history'; end if;
end
$audit_reader$;

-- A member without view_audit_log cannot read audit rows or use the RPC.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
do $audit_denied$
begin
  if public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','view_audit_log') then
    raise exception 'ordinary_member_unexpectedly_has_audit_permission';
  end if;
  if exists (select 1 from public.server_audit_logs where server_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
    raise exception 'audit_rls_exposed_rows_to_unauthorized_member';
  end if;
  begin
    perform * from public.list_server_audit_log(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, null, null, null, 10
    );
    raise exception 'audit_rpc_should_deny_unauthorized_member';
  exception when others then
    if sqlerrm <> 'missing_permission:view_audit_log' then raise; end if;
  end;
end
$audit_denied$;

-- Administrator permission implicitly includes audit access.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $audit_admin$
begin
  if not public.has_server_permission('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','view_audit_log')
     or not exists (
       select 1 from public.list_server_audit_log(
         'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null, null, null, null, 10
       )
     ) then
    raise exception 'administrator_must_read_audit_log';
  end if;
end
$audit_admin$;

reset role;

\ir ../supabase/migrations/20261213023324_server_admin_actions.sql
do $test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
  r uuid:=gen_random_uuid();
  s uuid:=gen_random_uuid(); token text:=left(replace(gen_random_uuid()::text,'-',''),9);
begin
  insert into auth.users(id) values (a),(b),(c);
  insert into public.servers(id,owner_id,name) values(s,a,'Teste Shiqi');
  insert into public.server_members(server_id,user_id,role,temporary_membership)
    values(s,a,'owner',false),(s,b,'member',false),(s,c,'member',true);
  insert into public.server_invites(code,server_id,created_by) values(token,s,a);
  perform set_config('request.jwt.claim.sub',b::text,true);
  begin
    perform public.transfer_server_ownership(s,c,'Teste Shiqi');
    raise exception 'non-owner accepted';
  exception when others then if sqlerrm <> 'owner_required' then raise; end if; end;
  begin
    perform public.revoke_server_invite(s,token);
    raise exception 'member revoked';
  exception when others then if sqlerrm <> 'missing_permission:manage_invites' then raise; end if; end;
  insert into public.server_roles(id,server_id,name,position,permissions,created_by)
    values(r,s,'Convites',5,array['manage_invites'],a);
  insert into public.server_member_roles(server_id,user_id,role_id,assigned_by) values(s,b,r,a);
  if jsonb_array_length(public.list_server_invites(s))<>1 then raise exception 'delegated list failed'; end if;
  begin
    perform public.transfer_server_ownership(s,b,'Teste Shiqi');
    raise exception 'delegated transfer accepted';
  exception when others then if sqlerrm <> 'owner_required' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',a::text,true);
  begin
    perform public.transfer_server_ownership(s,c,'Teste Shiqi');
    raise exception 'temporary accepted';
  exception when others then if sqlerrm <> 'invalid_recipient' then raise; end if; end;
  begin
    perform public.transfer_server_ownership(s,b,'errado');
    raise exception 'name mismatch accepted';
  exception when others then if sqlerrm <> 'server_name_confirmation_mismatch' then raise; end if; end;
  if jsonb_array_length(public.list_server_invites(s))<>1 then raise exception 'missing invite'; end if;
  perform public.revoke_server_invite(s,token);
  begin
    perform public.join_server_with_invite(token);
    raise exception 'revoked invite accepted';
  exception when others then if sqlerrm <> 'invalid_invite' then raise; end if; end;
  perform public.transfer_server_ownership(s,b,'Teste Shiqi');
  if not exists(select 1 from public.servers where id=s and owner_id=b)
    or not exists(select 1 from public.server_members where server_id=s and user_id=b and role='owner')
    or not exists(select 1 from public.server_members where server_id=s and user_id=a and role='member')
    or not exists(select 1 from public.server_audit_logs where server_id=s and action='invite.revoked')
    or not exists(select 1 from public.server_audit_logs where server_id=s and target_id=b and action='server.updated')
    then raise exception 'inconsistent transfer or missing audit'; end if;
end $test$;

\ir ../supabase/migrations/20261213030103_channel_category_controls.sql
do $case$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
  c uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); d uuid;
begin
  insert into auth.users(id) values(a),(b);
  perform set_config('request.jwt.claim.sub',a::text,true);
  insert into public.servers(id,name,owner_id) values(s,'Teste de canais',a);
  insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
  insert into public.server_categories(id,name,server_id) values(g,'Grupo',s);
  insert into public.channels(id,server_id,name,kind) values(c,s,'Sala','text'),(v,s,'Voz','voice');
  perform set_config('request.jwt.claim.sub',b::text,true);
  begin
    perform public.manage_channel_settings(s,'channel',c,'delete','{"confirm":"Sala"}');
    raise exception 'member accepted';
  exception when others then if sqlerrm <> 'missing_permission:manage_channels' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.manage_channel_settings(s,'channel',c,'save',jsonb_build_object('name','Clube','category',g,'slow',30,'restricted',true,'icon','🌙'));
  perform set_config('request.jwt.claim.sub',b::text,true);
  if private.has_channel_permission(c,'view_channel',b) then raise exception 'private visible'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  d:=public.manage_channel_settings(s,'channel',c,'duplicate','{"name":"Cópia"}');
  perform set_config('request.jwt.claim.sub',b::text,true);
  if private.has_channel_permission(d,'view_channel',b) then raise exception 'copy visible'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.manage_channel_settings(s,'channel',d,'sync','{}');
  perform set_config('request.jwt.claim.sub',b::text,true);
  if not private.has_channel_permission(d,'view_channel',b) then raise exception 'sync failed'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.manage_channel_settings(s,'channel',d,'move',jsonb_build_object('target',c));
  if not exists(select from public.channels where id=d and position=1 and icon='🌙' and slow_seconds=30) then raise exception 'move failed'; end if;
  perform public.manage_channel_settings(s,'channel',d,'delete','{"confirm":"Cópia"}');
  insert into public.messages(channel_id,author_id,content) values(c,a,'teste');
  begin
    insert into public.messages(channel_id,author_id,content) values(c,a,'teste dois');
    raise exception 'interval ignored';
  exception when others then if sqlerrm <> 'channel_slow_mode' then raise; end if; end;
  perform public.manage_channel_settings(s,'channel',v,'save','{"name":"Dupla","capacity":1}');
  insert into public.voice_members(channel_id,user_id,session_id) values(v,a,gen_random_uuid());
  begin
    insert into public.voice_members(channel_id,user_id,session_id) values(v,b,gen_random_uuid());
    raise exception 'limit ignored';
  exception when others then if sqlerrm <> 'channel_voice_limit' then raise; end if; end;
  begin
    perform public.manage_channel_settings(s,'category',g,'delete','{"confirm":"Grupo"}');
    raise exception 'category removed';
  exception when others then if sqlerrm <> 'category_not_empty' then raise; end if; end;
end $case$;

-- Exercise every moderation scenario against the complete migration chain.
alter table public.server_members add column if not exists joined_at timestamptz not null default now();
\ir ../supabase/migrations/20261213112325_member_moderation_and_roles.sql
\ir ../supabase/migrations/20261213114949_automatic_server_protection.sql
\ir ../supabase/migrations/20261213120519_server_moderation_center.sql
\ir ../supabase/migrations/20261213122404_server_message_reports.sql
\ir ../supabase/migrations/20261213124001_progressive_server_warnings.sql
\ir ../supabase/migrations/20261213125209_server_sanction_appeals.sql
\ir ../supabase/migrations/20261213131906_realtime_moderation_inbox.sql
\ir ../supabase/migrations/20261213135318_server_moderation_stats.sql
\ir ../supabase/migrations/20261213140724_advanced_server_automod.sql
\ir ../supabase/migrations/20261213164220_automod_progressive_warnings.sql
\ir ../supabase/migrations/20261213170841_automod_incident_log.sql
\ir ../supabase/migrations/20261213181027_server_member_nicknames_and_batch_roles.sql
\ir ../supabase/migrations/20261213182024_duplicate_category_channels.sql
\ir ../supabase/migrations/20261213183132_server_audit_comparisons_and_filters.sql
\ir ../supabase/migrations/20261213214839_invite_admin_history_batch.sql
\ir ../supabase/migrations/20261213215411_server_emotes.sql
\ir ../supabase/migrations/20261213220832_server_incoming_hooks.sql
\ir ../supabase/migrations/20261213221834_channel_hook_routes.sql
\ir ../supabase/migrations/20261213223230_hook_chat_avatars.sql
\ir ../supabase/migrations/20261213225147_server_command_bots.sql
\ir ../supabase/migrations/20261214020200_update_server_event.sql
\ir ../supabase/migrations/20261214021200_event_attendance.sql
\ir ../supabase/migrations/20261214022000_event_notices.sql
\ir ../supabase/migrations/20261214023000_community_guides.sql
\ir ../supabase/migrations/20261214024000_community_welcome.sql
\ir ../supabase/migrations/20261214025000_server_rules.sql
\ir ../supabase/migrations/20261214025100_legacy_voice_rules.sql
\ir ../supabase/migrations/20261214030000_server_verification.sql
create table if not exists auth.mfa_factors(user_id uuid, status text);
\ir ../supabase/migrations/20261214033500_server_asset_uploads.sql
\ir ../supabase/migrations/20261214040000_app_directory.sql
\ir ../supabase/migrations/20261214043000_event_voice.sql
\ir ../supabase/migrations/20261214050000_dynamic_agenda.sql
\ir ../supabase/migrations/20261214053000_personal_event_reminders.sql

do $test$
declare other_server uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); r uuid;
begin
 insert into auth.users(id) values(a),(b),(c);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Equipe',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member'),(s,c,'member');
 insert into public.channels(id,server_id,name,kind) values(t,s,'Texto','text'),(v,s,'Voz','voice');
 r:=public.create_server_role_full(s,'Equipe','#5544AA',array['moderate_members'],'solid','','#5544AA','#CCAAFF');
 perform public.assign_server_role(s,b,r,true);
 perform set_config('request.jwt.claim.sub',b::text,true);
 if public.has_server_permission(s,'kick_members') then raise exception 'extra grants'; end if;
 begin
  perform public.moderate_server_member(s,a,'warn','teste',null);
  raise exception 'owner accepted';
 exception when others then if sqlerrm<>'role_hierarchy_violation' then raise; end if; end;
 perform public.moderate_server_member(s,c,'warn','aviso',null);
 perform public.moderate_server_member(s,c,'mute','teste',5);
 if jsonb_array_length(public.server_moderation_center(s))<>1
    or public.server_moderation_center(s)#>>'{0,until}' is null
    or public.server_moderation_center(s)#>>'{0,warnings}' is distinct from '1'
    or (public.server_moderation_center(s)->0) ? 'reason' then raise exception 'bad summary'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(other_server,'Outra equipe',a);
 insert into public.server_members(server_id,user_id,role) values(other_server,a,'owner'),(other_server,c,'member');
 if public.server_moderation_center(other_server)<>'[]'::jsonb then raise exception 'server leak'; end if;
 perform public.assign_server_role(s,c,r,true);
 perform set_config('request.jwt.claim.sub',b::text,true);
 if public.server_moderation_center(s)<>'[]'::jsonb then raise exception 'peer leaked'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.assign_server_role(s,c,r,false);
 perform set_config('request.jwt.claim.sub',c::text,true);
 begin
  perform public.server_moderation_center(s);
  raise exception 'summary leaked';
 exception when others then if sqlerrm<>'missing_permission:moderate_members' then raise; end if; end;
 if private.can_post(t) or public.can_speak_in_channel(v) or not private.can_view_channel(t) then raise exception 'bad timeout'; end if;
 if jsonb_array_length(public.member_moderation_history(s,c)->'items')<>2 then raise exception 'missing notices'; end if;
 begin
  perform public.member_moderation_history(s,b);
  raise exception 'history leaked';
 exception when others then if sqlerrm<>'missing_permission:moderate_members' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.moderate_server_member(s,c,'unmute','liberado',null);
 if public.server_moderation_center(s)#>>'{0,until}' is not null then raise exception 'stale mute'; end if;
 perform set_config('request.jwt.claim.sub',c::text,true);
 if not private.can_post(t) or not public.can_speak_in_channel(v) then raise exception 'not restored'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.moderate_server_member(s,c,'mute','expiração',5);
 update private.member_actions set expires_at=now()-interval '1 second' where server_id=s and action='mute';
 if public.server_moderation_center(s)#>>'{0,until}' is not null then raise exception 'stale mute'; end if;
 perform set_config('request.jwt.claim.sub',c::text,true);
 if not private.can_post(t) or not public.can_speak_in_channel(v) then raise exception 'timeout expired'; end if;
 if (select count(*) from public.server_audit_logs where server_id=s and action in ('member.warn','member.mute','member.unmute'))<>4 then raise exception 'audit missing'; end if;
end $test$;

do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); u uuid;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
 insert into public.channels(id,server_id,name,kind) values(t,s,'Geral','text'),(v,s,'Outro','text');
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
  perform public.server_guard_settings(s,'{"surge":false}');
  raise exception 'member accepted';
 exception when others then if sqlerrm<>'missing_permission:manage_server' then raise; end if; end;
 insert into public.messages(channel_id,author_id,content) values(t,b,'Exemplo'),(v,b,' exemplo ');
 begin
  insert into public.messages(channel_id,author_id,content) values(t,b,'EXEMPLO');
  raise exception 'duplicate accepted';
 exception when others then if sqlerrm<>'guard_repeats' then raise; end if; end;
 begin
  insert into public.messages(channel_id,author_id,content) values(t,b,'@a @b @c @d @e @f');
  raise exception 'mentions accepted';
 exception when others then if sqlerrm<>'guard_mentions' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 for i in 1..9 loop
  u:=gen_random_uuid(); insert into auth.users(id) values(u);
  insert into public.server_members(server_id,user_id,role) values(s,u,'member');
 end loop;
 u:=gen_random_uuid(); insert into auth.users(id) values(u);
 begin
  insert into public.server_members(server_id,user_id,role) values(s,u,'member');
  raise exception 'surge accepted';
 exception when others then if sqlerrm<>'guard_surge' then raise; end if; end;
 perform public.server_guard_settings(s,'{"pause":true}');
 begin
  insert into public.server_members(server_id,user_id,role) values(s,u,'member');
  raise exception 'paused accepted';
 exception when others then if sqlerrm<>'guard_paused' then raise; end if; end;
 perform public.server_guard_settings(s,'{"pause":false,"repeats":false}');
 insert into public.server_members(server_id,user_id,role) values(s,u,'member');
 insert into public.messages(channel_id,author_id,content) values(t,b,'EXEMPLO');
 perform set_config('request.jwt.claim.sub',u::text,true);
 insert into public.messages(channel_id,author_id,content) values(t,u,'https://example.org/1'),(v,u,'https://example.org/2');
 begin
  insert into public.messages(channel_id,author_id,content) values(t,u,'www.example.org');
  raise exception 'links accepted';
 exception when others then if sqlerrm<>'guard_links' then raise; end if; end;
end $test$;

do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); mid bigint; rid bigint; q jsonb;
begin
 insert into auth.users(id) values(a),(b),(c);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Reports',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member'),(s,c,'member');
 insert into public.channels(id,server_id,name,kind) values(t,s,'Texto','text');
 perform set_config('request.jwt.claim.sub',b::text,true);
 insert into public.messages(channel_id,author_id,content) values(t,b,'Original') returning id into mid;
 perform set_config('request.jwt.claim.sub',c::text,true);
 perform public.report_server_message(s,mid,'Teste');
 begin
  perform public.report_server_message(s,mid,'Teste');
  raise exception 'duplicate';
 exception when others then if sqlerrm<>'report_duplicate' then raise; end if; end;
 begin
  perform public.server_report_queue(s,false,null);
  raise exception 'leak';
 exception when others then if sqlerrm<>'missing_permission:moderate_members' then raise; end if; end;
 delete from public.messages where id=mid;
 perform set_config('request.jwt.claim.sub',a::text,true);
 q:=public.server_report_queue(s,false,null);
 if q#>>'{0,evidence}' is distinct from 'Original' or (q->0)?'reporter' then raise exception 'bad evidence'; end if;
 rid:=(q#>>'{0,id}')::bigint;
 perform public.review_server_report(s,rid,'resolved','Revisado');
 begin
  perform public.review_server_report(s,rid,'dismissed','Duplicado');
  raise exception 'double review';
 exception when others then if sqlerrm<>'report_unavailable' then raise; end if; end;
 if public.server_report_queue(s,true,null)#>>'{0,note}' is distinct from 'Revisado' then raise exception 'missing decision'; end if;
end $test$;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); r uuid; plan jsonb;
begin
 insert into auth.users(id) values(a),(b),(c);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Equipe',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member'),(s,c,'member');
 r:=public.create_server_role_full(s,'Equipe','#5544AA',array['moderate_members'],'solid','','#5544AA','#CCAAFF');
 perform public.assign_server_role(s,b,r,true);
 perform public.moderate_server_member(s,c,'warn','anterior',null);
 update private.member_actions set created_at=clock_timestamp()-interval '1 minute' where server_id=s and member_id=c and action='warn';
 perform public.warning_settings(s,'{"days":7,"mute_at":2,"minutes":15,"ban_at":3}');
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
  perform public.warning_settings(s,'{}');
  raise exception 'unauthorized settings';
 exception when others then if sqlerrm<>'missing_permission:manage_server' then raise; end if; end;
 begin
  perform public.moderate_server_member(s,c,'warn','old',null);
  raise exception 'bypass';
 exception when others then if sqlerrm<>'warning_changed' then raise; end if; end;
 plan:=public.progressive_warning(s,c,'um',null);
 if plan->>'effect'<>'warn' or plan->>'count'<>'1' then raise exception 'retroactive'; end if;
 perform public.progressive_warning(s,c,'um',plan);
 begin
  perform public.progressive_warning(s,c,'dois',plan);
  raise exception 'stale';
 exception when others then if sqlerrm<>'warning_changed' then raise; end if; end;
 plan:=public.progressive_warning(s,c,'dois',null);
 perform public.progressive_warning(s,c,'dois',plan);
 if private.muted_until(s,c) is null then raise exception 'not muted'; end if;
 begin
  perform public.progressive_warning(s,c,'tres',null);
  raise exception 'ban allowed';
 exception when others then if sqlerrm<>'warning_needs_ban' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 plan:=public.progressive_warning(s,c,'tres',null);
 perform public.progressive_warning(s,c,'tres',plan);
 if not exists(select from public.server_bans where server_id=s and user_id=c) then raise exception 'not banned'; end if;
end $test$;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); item jsonb; rid uuid; k text;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Recursos',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
 perform public.warning_settings(s,'{"days":7,"minutes":15,"mute_at":2,"ban_at":0}');
 foreach k in array array['warn','mute','ban'] loop
  if k='ban' then perform public.ban_member(s,b);
  elsif k='warn' then perform public.progressive_warning(s,b,'Teste',public.progressive_warning(s,b,'Teste',null));
  else perform public.moderate_server_member(s,b,'mute','Teste',15); end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  item:=public.list_appeals(null,false,0)->0;
  if item->>'kind' is distinct from k then raise exception 'missing sanction %',k; end if;
  perform public.submit_appeal(s,k,item->>'key','Rever');
  begin
   perform public.submit_appeal(s,k,item->>'key','Duplicado');
   raise exception 'duplicate';
  exception when others then if sqlerrm<>'duplicate_appeal' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',a::text,true);
  rid:=(public.list_appeals(s,false,0)#>>'{0,id}')::uuid;
  perform public.decide_appeal(s,rid,true,'Aceito');
  if k='warn' and public.progressive_warning(s,b,'Teste',null)->>'count'<>'1' then raise exception 'count'; end if;
  if k='mute' and private.muted_until(s,b)>now() then raise exception 'mute'; end if;
  if k='ban' and exists(select from public.server_bans where server_id=s) then raise exception 'ban'; end if;
 end loop;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if jsonb_array_length(public.list_appeals(null,true,0))<>3 then raise exception 'history'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.server_members(server_id,user_id,role) values(s,b,'member');
 perform public.ban_member(s,b);
 perform set_config('request.jwt.claim.sub',b::text,true);
 item:=public.list_appeals(null,false,0)->0;
 perform public.submit_appeal(s,'ban',item->>'key','Revisar');
 begin
  perform public.list_appeals(s,false,0);
  raise exception 'queue leaked';
 exception when others then if sqlerrm<>'missing_permission:moderate_members' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.unban_member(s,b);
 insert into public.server_members(server_id,user_id,role) values(s,b,'member');
 perform public.ban_member(s,b);
 rid:=(public.list_appeals(s,false,0)#>>'{0,id}')::uuid;
 perform public.decide_appeal(s,rid,true,'Anterior');
 if not exists(select from public.server_bans where server_id=s and user_id=b) then raise exception 'new ban removed'; end if;
 begin
  perform public.decide_appeal(s,rid,false,'Duplicado');
  raise exception 'double decision';
 exception when others then if sqlerrm<>'invalid_appeal' then raise; end if; end;
end $test$;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); mid bigint; eid uuid; rid uuid; k text;
begin
 insert into auth.users(id) values(a),(b),(c);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Avisos',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member'),(s,c,'member');
 insert into public.channels(id,server_id,name,kind) values(t,s,'Texto','text');
 perform set_config('request.jwt.claim.sub',b::text,true);
 insert into public.messages(channel_id,author_id,content) values(t,b,'Original') returning id into mid;
 perform set_config('request.jwt.claim.sub',c::text,true);
 perform public.report_server_message(s,mid,'Teste');
 if public.moderation_inbox()<>'[]' then raise exception 'report leak'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 eid:=(public.moderation_inbox()#>>'{0,id}')::uuid;
 if eid is null or public.moderation_inbox(array[eid])#>>'{0,unread}' is distinct from 'false' then raise exception 'read failed'; end if;
 perform public.moderate_server_member(s,b,'warn','Confidencial',null);
 perform public.ban_member(s,b);
 perform set_config('request.jwt.claim.sub',b::text,true);
 if private.can_read_moderation_event(eid) or jsonb_array_length(public.moderation_inbox())<>2 or public.moderation_inbox()::text like '%Confidencial%' then raise exception 'isolation'; end if;
 select sanction_id::text into k from public.server_bans where server_id=s and user_id=b;
 perform public.submit_appeal(s,'ban',k,'Rever');
 perform set_config('request.jwt.claim.sub',a::text,true);
 rid:=(public.list_appeals(s,false,0)#>>'{0,id}')::uuid;
 perform public.decide_appeal(s,rid,false,'Negado');
 perform set_config('request.jwt.claim.sub',b::text,true);
 if public.moderation_inbox()#>>'{0,kind}' is distinct from 'denied' then raise exception 'missing decision'; end if;
end $test$;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); d jsonb; k text; ch uuid:=gen_random_uuid();
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Equipe',a),(t,'Outro',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member'),(t,a,'owner');
 perform public.moderate_server_member(s,b,'warn','privado',null);
 select id::text into k from private.member_actions where server_id=s;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.submit_appeal(s,'warn',k,'privado');
 begin
  perform public.moderation_stats(s,7);
  raise exception 'leak';
 exception when others then if sqlerrm<>'stats_forbidden' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.decide_appeal(s,(select id from private.appeals where server_id=s),false,'privado');
 insert into public.channels(id,server_id,name,kind) values(ch,s,'Texto','text');
 insert into private.server_reports(server_id,channel_id,message_id,author_id,reporter,evidence,sent_at,reason,created_at)
 values(s,ch,1,b,a,'privado',now(),'privado',now()),(s,ch,2,b,a,'privado',now(),'privado',now()-interval '10 days');
 perform public.moderate_server_member(s,b,'mute','privado',5);
 perform public.ban_member(s,b);
 d:=public.moderation_stats(s,7);
 if d#>>'{days,6,reports}' is distinct from '1' or d#>>'{days,6,mutes}' is distinct from '1'
 or d#>>'{days,6,bans}' is distinct from '1' or public.moderation_stats(s,30)#>>'{days,19,reports}' is distinct from '1'
 then raise exception 'period mismatch %',d; end if;
 if jsonb_array_length(d->'days')<>7 or d#>>'{days,6,warnings}' is distinct from '1'
 or d#>>'{days,6,appeals}' is distinct from '1' or d#>>'{staff,0,reviews}' is distinct from '1'
 or d::text like '%privado%' then raise exception 'wrong totals %',d; end if;
 if public.moderation_stats(t,30)->'staff'<>'[]' then raise exception 'cross server'; end if;
end $test$;

do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); rid uuid; mid bigint; rule jsonb;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Equipe',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
 insert into public.channels(id,server_id,name,kind) values(t,s,'Texto','text'),(v,s,'Outro','text');
 rid:=public.create_server_role_full(s,'Equipe','#5544AA',array['moderate_members'],'solid','','#5544AA','#CCAAFF');
 rule:=public.automod_settings(s,jsonb_build_object('name','Teste','enabled',true,'terms',array['bloqueado'],'links','allow','domains',array['teste.org'],'channels',array[t],'roles','[]'::jsonb,'skip_channels','[]'::jsonb,'skip_roles',array[rid]))->0;
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
  perform public.automod_settings(s);
  raise exception 'settings leak';
 exception when others then if sqlerrm<>'missing_permission:manage_server' then raise; end if; end;
 insert into public.messages(channel_id,author_id,content) values(v,b,'BLOQUEADO');
 insert into public.messages(channel_id,author_id,content) values(t,b,'https://sub.teste.org/abc') returning id into mid;
  update public.messages set content='BLOQUEADO' where id=mid;
  if found then raise exception 'edit allowed'; end if;
  insert into public.messages(channel_id,author_id,content) values(t,b,'https://teste.org.falso.com');
  if found then raise exception 'link allowed'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.assign_server_role(s,b,rid,true);
 perform set_config('request.jwt.claim.sub',b::text,true);
 insert into public.messages(channel_id,author_id,content) values(t,b,'bloqueado por cargo exceto este');
 perform set_config('request.jwt.claim.sub',a::text,true);
 rule:=public.automod_settings(s,rule||jsonb_build_object('roles',array[rid],'skip_roles','[]'::jsonb,'links','deny','channels','[]'::jsonb,'skip_channels',array[v]))->0;
 perform set_config('request.jwt.claim.sub',b::text,true);
  insert into public.messages(channel_id,author_id,content) values(t,b,'www.teste.org');
  if found then raise exception 'domain allowed'; end if;
 insert into public.messages(channel_id,author_id,content) values(v,b,'bloqueado fora da regra');
 begin
  insert into public.messages(channel_id,author_id,content) values(v,b,'@a @b @c @d @e @f');
  raise exception 'guard bypass';
 exception when others then if sqlerrm<>'guard_mentions' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 rule:=public.automod_settings(s,rule||'{"enabled":false}'::jsonb)->0;
 begin
  perform public.automod_settings(s,rule||'{"revision":1}'::jsonb,true);
  raise exception 'stale delete';
 exception when others then if sqlerrm<>'automod_stale' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',b::text,true);
 insert into public.messages(channel_id,author_id,content) values(t,b,'bloqueado apenas se ativa');
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.automod_settings(s,rule,true);
 if public.automod_settings(s)<>'[]'::jsonb then raise exception 'not deleted'; end if;
end $test$;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); ch uuid:=gen_random_uuid(); mid bigint;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
 insert into public.channels(id,server_id,name,kind) values(ch,s,'Texto','text');
 perform public.automod_settings(s,'{"name":"Teste","terms":["vedado"],"enabled":true,"domains":[],"links":"allow","roles":[],"channels":[],"skip_channels":[],"skip_roles":[]}');
 perform public.warning_settings(s,'{"days":7,"auto_every":2,"minutes":15,"mute_at":2,"ban_at":3}');
  insert into public.messages(channel_id,author_id,content) values(ch,a,'vedado');
  if found then raise exception 'owner bypassed filter'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
  perform public.warning_settings(s,'{"auto_every":2}');
  raise exception 'member changed rules';
 exception when others then if sqlerrm<>'missing_permission:manage_server' then raise; end if; end;
 insert into public.messages(channel_id,author_id,content) values(ch,b,'texto original') returning id into mid;
 insert into public.messages(channel_id,author_id,content) values(ch,b,'vedado'),(ch,b,'vedado');
 update private.automod_strikes set last_hit=now()-interval '25 hours',hits=array[now()-interval '25 hours'] where server_id=s;
 insert into public.messages(channel_id,author_id,content) values(ch,b,'vedado');
 if exists(select from private.member_actions where server_id=s) then raise exception 'rapid repeat'; end if;
 update private.automod_strikes set last_hit=now()-interval '1 minute' where server_id=s;
 update public.messages set content='https://teste.org' where id=mid;
 if not exists(select from public.messages where id=mid and content='texto original') or
 (select count(*) from private.member_actions where server_id=s and action='warn')<>1 then raise exception 'edit'; end if;
 for i in 1..2 loop
  update private.automod_strikes set last_hit=now()-interval '1 minute' where server_id=s;
  insert into public.messages(channel_id,author_id,content) values(ch,b,'vedado');
 end loop;
 if (select count(*) from public.messages where channel_id=ch)<>1 or private.muted_until(s,b) is null
 or (select count(*) from private.member_actions where server_id=s)<>3
 or exists(select from public.server_bans where server_id=s) then raise exception 'progression'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.moderate_server_member(s,b,'unmute','Revisão',null);
 perform set_config('request.jwt.claim.sub',b::text,true);
 for i in 1..2 loop
  update private.automod_strikes set last_hit=now()-interval '1 minute' where server_id=s;
  insert into public.messages(channel_id,author_id,content) values(ch,b,'vedado');
 end loop;
 if exists(select from public.server_bans where server_id=s)
 or (select count(*) from private.member_actions where server_id=s and action='warn')<>3
 or (select count(*) from public.server_audit_logs where server_id=s and details->>'automod'='true')<>4
 then raise exception 'ban threshold'; end if;
end $test$;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); ch uuid:=gen_random_uuid(); mid bigint; rows jsonb; mod_id uuid:=gen_random_uuid(); role_id uuid;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
 insert into public.channels(id,server_id,name,kind) values(ch,s,'Texto','text');
 perform public.automod_settings(s,'{"name":"Termos","terms":["vedado"],"enabled":true,"domains":[],"links":"off","roles":[],"channels":[],"skip_channels":[],"skip_roles":[]}');
 perform public.automod_settings(s,'{"name":"Sites","terms":[],"enabled":true,"domains":[],"links":"allow","roles":[],"channels":[],"skip_channels":[],"skip_roles":[]}');
 perform set_config('request.jwt.claim.sub',b::text,true);
 insert into public.messages(channel_id,author_id,content) values(ch,b,'original') returning id into mid;
 update public.messages set content='vedado https://example.org' where id=mid;
 begin
  perform public.automod_history(s);
  raise exception 'leak';
 exception when others then if sqlerrm<>'missing_permission:moderate_members' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 rows:=public.automod_history(s,null,'Sites','link');
 if jsonb_array_length(rows)<>1 or jsonb_array_length(rows#>'{0,matches}')<>2 or rows#>>'{0,edited}'<>'true' or
 not exists(select from public.messages where id=mid and content='original') then raise exception 'bad history %',rows; end if;
 perform public.warning_settings(s,'{"days":7,"auto_every":2,"minutes":15,"mute_at":1,"ban_at":0}');
 perform set_config('request.jwt.claim.sub',b::text,true);
 insert into public.messages(channel_id,author_id,content) values(ch,b,'vedado'),(ch,b,'vedado');
 update private.automod_strikes set last_hit=now()-interval '1 minute' where server_id=s;
 insert into public.messages(channel_id,author_id,content) values(ch,b,'vedado');
 perform set_config('request.jwt.claim.sub',a::text,true);
 rows:=public.automod_history(s);
 if rows#>>'{0,outcome}' is distinct from 'mute' or rows#>>'{1,outcome}' is distinct from 'repeat'
 or rows#>>'{2,outcome}' is distinct from 'counted' or rows#>>'{0,attempts}' is distinct from '4'
 or jsonb_array_length(public.automod_history(s,null,'','penalty'))<>1 then raise exception 'bad counts %',rows; end if;
 insert into auth.users(id) values(mod_id);
 insert into public.server_members(server_id,user_id,role) values(s,mod_id,'member');
 role_id:=public.create_server_role_full(s,'Equipe','#5544AA',array['moderate_members'],'solid','','#5544AA','#CCAAFF');
 perform public.assign_server_role(s,mod_id,role_id,true);
 perform set_config('request.jwt.claim.sub',mod_id::text,true);
 if jsonb_array_length(public.automod_history(s))<>4 then raise exception 'moderator access'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.manage_channel_settings(s,'channel',ch,'save','{"name":"Privado","restricted":true}');
 perform set_config('request.jwt.claim.sub',mod_id::text,true);
 if public.automod_history(s)<>'[]'::jsonb then raise exception 'private channel leak'; end if;
end $test$;
rollback;
