-- Per-category and per-channel permission overrides.
-- The effective order is: server defaults -> category -> channel.
-- Within each scope: @everyone -> aggregated roles -> individual member.
create table if not exists public.server_permission_overrides (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id) on delete cascade,
  scope_type text not null check (scope_type in ('category', 'channel')),
  scope_id uuid not null,
  target_type text not null check (target_type in ('everyone', 'role', 'member')),
  target_id uuid,
  allow_permissions text[] not null default '{}'::text[],
  deny_permissions text[] not null default '{}'::text[],
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (target_type = 'everyone' and target_id is null)
    or (target_type in ('role', 'member') and target_id is not null)
  ),
  check (
    cardinality(allow_permissions) <= 4
    and cardinality(deny_permissions) <= 4
    and allow_permissions <@ array['view_channel','send_messages','connect','speak']::text[]
    and deny_permissions <@ array['view_channel','send_messages','connect','speak']::text[]
    and not (allow_permissions && deny_permissions)
  )
);

create unique index if not exists server_permission_overrides_unique_target
  on public.server_permission_overrides(
    server_id, scope_type, scope_id, target_type,
    coalesce(target_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );
create index if not exists server_permission_overrides_scope_idx
  on public.server_permission_overrides(server_id, scope_type, scope_id);

create or replace function private.validate_server_permission_override()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.scope_type = 'category' then
    if not exists (
      select 1 from public.server_categories c
      where c.id = new.scope_id and c.server_id = new.server_id
    ) then raise exception 'invalid_permission_scope'; end if;
  elsif not exists (
    select 1 from public.channels c
    where c.id = new.scope_id and c.server_id = new.server_id
      and c.kind in ('text','voice')
  ) then
    raise exception 'invalid_permission_scope';
  end if;

  if new.target_type = 'role' and not exists (
    select 1 from public.server_roles r
    where r.id = new.target_id and r.server_id = new.server_id and not r.is_default
  ) then raise exception 'invalid_permission_target'; end if;

  if new.target_type = 'member' and not exists (
    select 1 from public.server_members m
    where m.server_id = new.server_id and m.user_id = new.target_id
  ) then raise exception 'invalid_permission_target'; end if;

  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists server_permission_overrides_validate on public.server_permission_overrides;
create trigger server_permission_overrides_validate
before insert or update on public.server_permission_overrides
for each row execute function private.validate_server_permission_override();

alter table public.server_permission_overrides enable row level security;
drop policy if exists server_permission_overrides_select_managers on public.server_permission_overrides;
create policy server_permission_overrides_select_managers
  on public.server_permission_overrides
  for select to authenticated
  using (public.has_server_permission(server_id, 'manage_channels'));

revoke all on public.server_permission_overrides from anon, authenticated;
grant select on public.server_permission_overrides to authenticated;
grant all on public.server_permission_overrides to service_role;

-- Apply one scope's overrides without exposing the override table to ordinary members.
create or replace function private.apply_channel_permission_scope(
  p_server uuid,
  p_scope_type text,
  p_scope_id uuid,
  p_user uuid,
  p_permission text,
  p_current boolean
) returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_result boolean := coalesce(p_current, false);
  v_allow boolean := false;
  v_deny boolean := false;
  v_allow_list text[];
  v_deny_list text[];
begin
  select o.allow_permissions, o.deny_permissions
    into v_allow_list, v_deny_list
  from public.server_permission_overrides o
  where o.server_id = p_server and o.scope_type = p_scope_type
    and o.scope_id = p_scope_id and o.target_type = 'everyone';
  if found then
    if p_permission = any(coalesce(v_deny_list, '{}'::text[])) then v_result := false; end if;
    if p_permission = any(coalesce(v_allow_list, '{}'::text[])) then v_result := true; end if;
  end if;

  select coalesce(bool_or(p_permission = any(o.allow_permissions)), false),
         coalesce(bool_or(p_permission = any(o.deny_permissions)), false)
    into v_allow, v_deny
  from public.server_permission_overrides o
  join public.server_member_roles mr
    on mr.server_id = o.server_id and mr.role_id = o.target_id
   and mr.user_id = p_user
  where o.server_id = p_server and o.scope_type = p_scope_type
    and o.scope_id = p_scope_id and o.target_type = 'role';

  -- Like Discord, an allow from any assigned role wins over role-level denies.
  if v_allow then v_result := true;
  elsif v_deny then v_result := false;
  end if;

  select o.allow_permissions, o.deny_permissions
    into v_allow_list, v_deny_list
  from public.server_permission_overrides o
  where o.server_id = p_server and o.scope_type = p_scope_type
    and o.scope_id = p_scope_id and o.target_type = 'member'
    and o.target_id = p_user;
  if found then
    if p_permission = any(coalesce(v_deny_list, '{}'::text[])) then v_result := false; end if;
    if p_permission = any(coalesce(v_allow_list, '{}'::text[])) then v_result := true; end if;
  end if;

  return v_result;
end;
$function$;

create or replace function private.has_channel_permission(
  p_channel uuid,
  p_permission text,
  p_user uuid
) returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_server uuid;
  v_kind text;
  v_category uuid;
  v_allowed boolean := false;
begin
  if p_user is null or p_permission not in ('view_channel','send_messages','connect','speak') then
    return false;
  end if;

  select c.server_id, c.kind, c.category_id
    into v_server, v_kind, v_category
  from public.channels c where c.id = p_channel;
  if not found or v_server is null then return false; end if;

  if exists (select 1 from public.servers s where s.id = v_server and s.owner_id = p_user) then
    return true;
  end if;
  if not exists (
    select 1 from public.server_members m
    where m.server_id = v_server and m.user_id = p_user
  ) then return false; end if;

  -- Channel managers must be able to reach restricted channels to configure them.
  if p_permission = 'view_channel' and public.has_server_permission(v_server, 'manage_channels') then
    return true;
  end if;

  v_allowed := case p_permission
    when 'view_channel' then true
    when 'send_messages' then v_kind = 'text'
    when 'connect' then v_kind = 'voice'
    when 'speak' then v_kind = 'voice'
    else false
  end;

  if v_category is not null then
    v_allowed := private.apply_channel_permission_scope(
      v_server, 'category', v_category, p_user, p_permission, v_allowed
    );
  end if;
  v_allowed := private.apply_channel_permission_scope(
    v_server, 'channel', p_channel, p_user, p_permission, v_allowed
  );
  return v_allowed;
end;
$function$;

create or replace function private.has_category_permission(
  p_category uuid,
  p_permission text,
  p_user uuid
) returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare v_server uuid; v_allowed boolean := false;
begin
  if p_user is null or p_permission <> 'view_channel' then return false; end if;
  select c.server_id into v_server from public.server_categories c where c.id = p_category;
  if not found then return false; end if;
  if exists (select 1 from public.servers s where s.id = v_server and s.owner_id = p_user) then return true; end if;
  if not exists (select 1 from public.server_members m where m.server_id = v_server and m.user_id = p_user) then return false; end if;
  if public.has_server_permission(v_server, 'manage_channels') then return true; end if;
  return private.apply_channel_permission_scope(v_server, 'category', p_category, p_user, p_permission, true);
end;
$function$;

create or replace function private.is_channel_member(p_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select case
    when exists (
      select 1 from public.channels c
      where c.id = p_channel and c.server_id is null
    ) then private.is_dm_member(p_channel)
    else exists (
      select 1 from public.channels c
      join public.server_members m on m.server_id = c.server_id
      where c.id = p_channel and m.user_id = (select auth.uid())
        and (
          public.has_server_permission(c.server_id, 'manage_channels')
          or private.has_channel_permission(c.id, 'view_channel', (select auth.uid()))
        )
    )
  end;
$function$;

create or replace function private.can_post(p_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select case
    when exists (select 1 from public.channels c where c.id = p_channel and c.server_id is null)
      then private.is_dm_member(p_channel)
    else exists (
      select 1 from public.channels c
      join public.server_members m on m.server_id = c.server_id
      where c.id = p_channel and c.kind = 'text'
        and m.user_id = (select auth.uid())
        and private.has_channel_permission(c.id, 'view_channel', (select auth.uid()))
        and private.has_channel_permission(c.id, 'send_messages', (select auth.uid()))
    )
  end;
$function$;

-- Keep the polymorphic override table free of stale scopes and targets.
create or replace function private.cleanup_server_permission_overrides()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_table_name = 'server_categories' then
    delete from public.server_permission_overrides
    where server_id = old.server_id and scope_type = 'category' and scope_id = old.id;
  elsif tg_table_name = 'channels' then
    delete from public.server_permission_overrides
    where server_id = old.server_id and scope_type = 'channel' and scope_id = old.id;
  elsif tg_table_name = 'server_roles' then
    delete from public.server_permission_overrides
    where server_id = old.server_id and target_type = 'role' and target_id = old.id;
  elsif tg_table_name = 'server_members' then
    delete from public.server_permission_overrides
    where server_id = old.server_id and target_type = 'member' and target_id = old.user_id;
  end if;
  return old;
end;
$function$;

drop trigger if exists server_permission_override_category_cleanup on public.server_categories;
create trigger server_permission_override_category_cleanup
after delete on public.server_categories
for each row execute function private.cleanup_server_permission_overrides();

drop trigger if exists server_permission_override_channel_cleanup on public.channels;
create trigger server_permission_override_channel_cleanup
after delete on public.channels
for each row execute function private.cleanup_server_permission_overrides();

drop trigger if exists server_permission_override_role_cleanup on public.server_roles;
create trigger server_permission_override_role_cleanup
after delete on public.server_roles
for each row execute function private.cleanup_server_permission_overrides();

drop trigger if exists server_permission_override_member_cleanup on public.server_members;
create trigger server_permission_override_member_cleanup
after delete on public.server_members
for each row execute function private.cleanup_server_permission_overrides();

revoke all on function private.validate_server_permission_override(), private.cleanup_server_permission_overrides() from public, anon, authenticated;
revoke all on function private.apply_channel_permission_scope(uuid,text,uuid,uuid,text,boolean) from public, anon, authenticated;
revoke all on function private.has_channel_permission(uuid,text,uuid) from public, anon, authenticated;
revoke all on function private.has_category_permission(uuid,text,uuid) from public, anon, authenticated;
revoke all on function private.is_channel_member(uuid), private.can_post(uuid) from public, anon, authenticated;
grant execute on function private.is_channel_member(uuid), private.can_post(uuid) to authenticated, service_role;

-- Narrow wrappers expose only the caller's own effective visibility to RLS policies.
create or replace function private.can_view_channel(p_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select private.has_channel_permission(p_channel, 'view_channel', (select auth.uid()));
$function$;

create or replace function private.can_view_category(p_category uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select private.has_category_permission(p_category, 'view_channel', (select auth.uid()));
$function$;

revoke all on function private.can_view_channel(uuid), private.can_view_category(uuid) from public, anon;
grant execute on function private.can_view_channel(uuid), private.can_view_category(uuid) to authenticated;

-- Channel reads are protected at the database boundary. Preserve DM visibility.
alter table public.channels enable row level security;
drop policy if exists channels_select_member on public.channels;
create policy channels_select_member on public.channels
  for select to authenticated
  using (
    (server_id is not null and private.is_channel_member(id))
    or (server_id is null and private.is_dm_member(id))
  );

-- Message policies reuse the guarded helpers, so direct REST writes cannot bypass overrides.
alter table public.messages enable row level security;
drop policy if exists messages_select_member on public.messages;
create policy messages_select_member on public.messages
  for select to authenticated
  using (private.is_channel_member(channel_id));

drop policy if exists messages_insert_member on public.messages;
create policy messages_insert_member on public.messages
  for insert to authenticated
  with check (author_id = (select auth.uid()) and private.can_post(channel_id));

drop policy if exists messages_update_own on public.messages;
create policy messages_update_own on public.messages
  for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()) and private.can_post(channel_id));

drop policy if exists messages_delete_own_or_owner on public.messages;
create policy messages_delete_own_or_owner on public.messages
  for delete to authenticated
  using (
    (author_id = (select auth.uid()) and private.is_channel_member(channel_id))
    or private.is_channel_owner(channel_id)
  );

-- Attachment downloads must follow the same text-channel visibility rules.
-- Keep the existing DM recipient privacy checks unchanged.
create or replace function private.can_read_attachment(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select (select auth.uid()) is not null and exists (
    select 1
    from public.messages m
    join public.channels c on c.id = m.channel_id
    where m.attachment_path = p_path
      and split_part(p_path, '/', 1) = m.author_id::text
      and split_part(p_path, '/', 2) <> ''
      and (
        (
          c.kind = 'text'
          and private.has_channel_permission(c.id, 'view_channel', (select auth.uid()))
        )
        or (
          c.kind = 'dm'
          and exists (
            select 1
            from public.dm_members mine
            where mine.channel_id = c.id
              and mine.user_id = (select auth.uid())
              and mine.state = 'active'
              and exists (
                select 1
                from public.dm_members other_member
                where other_member.channel_id = c.id
                  and other_member.user_id <> (select auth.uid())
                  and private.dm_allowed((select auth.uid()), other_member.user_id)
                  and (m.author_id = (select auth.uid()) or other_member.state = 'active')
              )
          )
        )
      )
  );
$function$;
revoke all on function private.can_read_attachment(text) from public, anon;
grant execute on function private.can_read_attachment(text) to authenticated;

-- Categories are visible when their own permission allows access or at least one
-- child channel is explicitly visible through a channel-level allow.
drop policy if exists server_categories_select_member on public.server_categories;
create policy server_categories_select_member on public.server_categories
  for select to authenticated
  using (
    public.is_server_member(server_id)
    and (
      private.can_view_category(id)
      or exists (
        select 1 from public.channels c
        where c.category_id = server_categories.id
          and private.can_view_channel(c.id)
      )
    )
  );

-- Existing messages RLS policies call these helpers, so reads and writes inherit
-- the same channel restrictions without changing the DM policy model.

-- Voice roster visibility follows view_channel; joining requires connect.
create or replace function private.is_voice_channel_member(p_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.channels c
    join public.server_members m on m.server_id = c.server_id
    where c.id = p_channel and c.kind = 'voice'
      and m.user_id = (select auth.uid())
      and (
        public.has_server_permission(c.server_id, 'manage_channels')
        or private.has_channel_permission(c.id, 'view_channel', (select auth.uid()))
      )
  );
$function$;

revoke all on function private.is_voice_channel_member(uuid) from public, anon;
grant execute on function private.is_voice_channel_member(uuid) to authenticated, service_role;

create or replace function private.can_voice_topic(p_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare v_channel uuid;
begin
  if p_topic !~ '^voice:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  v_channel := substring(p_topic from 7)::uuid;
  return exists (
    select 1 from public.channels c
    join public.server_members m on m.server_id = c.server_id
    where c.id = v_channel and c.kind = 'voice'
      and m.user_id = (select auth.uid())
      and private.has_channel_permission(c.id, 'connect', (select auth.uid()))
      and private.has_channel_permission(c.id, 'view_channel', (select auth.uid()))
  );
end;
$function$;

revoke all on function private.can_voice_topic(text) from public, anon;
grant execute on function private.can_voice_topic(text) to authenticated, service_role;

-- Require the effective connect permission for every session join/heartbeat.
create or replace function public.voice_join_session(p_channel uuid, p_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  if not private.has_channel_permission(p_channel, 'view_channel', (select auth.uid())) then
    raise exception 'missing_channel_permission:view_channel';
  end if;
  if not private.has_channel_permission(p_channel, 'connect', (select auth.uid())) then
    raise exception 'missing_channel_permission:connect';
  end if;
  perform private.aal2_impl__voice_join_session(p_channel, p_session);
end;
$function$;

create or replace function public.voice_ping_session(p_channel uuid, p_session uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  if not private.has_channel_permission(p_channel, 'view_channel', (select auth.uid()))
     or not private.has_channel_permission(p_channel, 'connect', (select auth.uid())) then
    raise exception 'missing_channel_permission:connect';
  end if;
  perform private.aal2_impl__voice_ping_session(p_channel, p_session);
end;
$function$;

revoke all on function public.voice_join_session(uuid, uuid), public.voice_ping_session(uuid, uuid) from public, anon;
grant execute on function public.voice_join_session(uuid, uuid), public.voice_ping_session(uuid, uuid) to authenticated;

-- A client cannot publish an unmuted state when the effective speak permission is denied.
create or replace function public.voice_set_state_session(
  p_session uuid,
  p_muted boolean,
  p_deafened boolean,
  p_video boolean,
  p_screen boolean
) returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_channel uuid;
  v_can_speak boolean;
begin
  perform private.assert_aal2();
  select vm.channel_id into v_channel
  from public.voice_members vm
  where vm.user_id = (select auth.uid()) and vm.session_id = p_session;
  if not found then raise exception 'voice_session_replaced'; end if;
  v_can_speak := private.has_channel_permission(v_channel, 'speak', (select auth.uid()));
  perform private.aal2_impl__voice_set_state_session(
    p_session,
    coalesce(p_muted, false) or not v_can_speak,
    p_deafened,
    p_video,
    p_screen
  );
end;
$function$;

revoke all on function public.voice_set_state_session(uuid, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.voice_set_state_session(uuid, boolean, boolean, boolean, boolean) to authenticated;

-- Read the caller's effective speak permission for client-side P2P microphone gating.
create or replace function public.can_speak_in_channel(p_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select private.has_channel_permission(p_channel, 'speak', (select auth.uid()));
$function$;
revoke all on function public.can_speak_in_channel(uuid) from public, anon;
grant execute on function public.can_speak_in_channel(uuid) to authenticated;

-- The RPC is the only mutation path; an empty allow/deny pair removes the override.
create or replace function public.set_channel_permission_override(
  p_server uuid,
  p_scope_type text,
  p_scope_id uuid,
  p_target_type text,
  p_target_id uuid,
  p_allow text[],
  p_deny text[]
) returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  uid uuid := (select auth.uid());
  allow_list text[] := coalesce(p_allow, '{}'::text[]);
  deny_list text[] := coalesce(p_deny, '{}'::text[]);
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_channels') then
    raise exception 'missing_permission:manage_channels';
  end if;
  if p_scope_type not in ('category','channel') then raise exception 'invalid_permission_scope'; end if;
  if p_target_type not in ('everyone','role','member') then raise exception 'invalid_permission_target'; end if;
  if (p_target_type = 'everyone' and p_target_id is not null)
     or (p_target_type <> 'everyone' and p_target_id is null) then
    raise exception 'invalid_permission_target';
  end if;
  if cardinality(allow_list) > 4 or cardinality(deny_list) > 4
     or array_position(allow_list, null) is not null or array_position(deny_list, null) is not null
     or not (allow_list <@ array['view_channel','send_messages','connect','speak']::text[])
     or not (deny_list <@ array['view_channel','send_messages','connect','speak']::text[])
     or allow_list && deny_list then
    raise exception 'invalid_channel_permissions';
  end if;

  -- Validate scope and target before replacing any existing record.
  if p_scope_type = 'category' then
    if not exists (select 1 from public.server_categories c where c.id = p_scope_id and c.server_id = p_server) then
      raise exception 'invalid_permission_scope';
    end if;
  elsif not exists (
    select 1 from public.channels c where c.id = p_scope_id and c.server_id = p_server
      and c.kind in ('text','voice')
  ) then raise exception 'invalid_permission_scope'; end if;

  if p_target_type = 'role' and not exists (
    select 1 from public.server_roles r where r.id = p_target_id and r.server_id = p_server and not r.is_default
  ) then raise exception 'invalid_permission_target'; end if;
  if p_target_type = 'member' and not exists (
    select 1 from public.server_members m where m.server_id = p_server and m.user_id = p_target_id
  ) then raise exception 'invalid_permission_target'; end if;

  delete from public.server_permission_overrides o
  where o.server_id = p_server and o.scope_type = p_scope_type
    and o.scope_id = p_scope_id and o.target_type = p_target_type
    and o.target_id is not distinct from p_target_id;

  if cardinality(allow_list) > 0 or cardinality(deny_list) > 0 then
    insert into public.server_permission_overrides(
      server_id, scope_type, scope_id, target_type, target_id,
      allow_permissions, deny_permissions, created_by
    ) values (
      p_server, p_scope_type, p_scope_id, p_target_type, p_target_id,
      allow_list, deny_list, uid
    );
  end if;
end;
$function$;

revoke all on function public.set_channel_permission_override(uuid,text,uuid,text,uuid,text[],text[]) from public, anon;
grant execute on function public.set_channel_permission_override(uuid,text,uuid,text,uuid,text[],text[]) to authenticated;

do $publication$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename = 'server_permission_overrides'
     ) then
    alter publication supabase_realtime add table public.server_permission_overrides;
  end if;
end
$publication$;
