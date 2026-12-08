-- Server roles and permission hierarchy.
-- Server ownership stays outside the role system and always outranks every role.

create table if not exists public.server_roles (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 32),
  color text not null default '#99AAB5' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  position integer not null default 0 check (position between 0 and 999999),
  permissions text[] not null default '{}'::text[]
    check (
      cardinality(permissions) <= 8
      and permissions <@ array[
        'manage_roles',
        'manage_channels',
        'manage_invites',
        'kick_members',
        'ban_members',
        'manage_events',
        'manage_server',
        'view_audit_log'
      ]::text[]
    ),
  is_default boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (server_id, id)
);

create unique index if not exists server_roles_name_ci
  on public.server_roles(server_id, lower(name));
create unique index if not exists server_roles_one_default
  on public.server_roles(server_id) where is_default;
create index if not exists server_roles_hierarchy_idx
  on public.server_roles(server_id, position desc);

create table if not exists public.server_member_roles (
  server_id uuid not null,
  user_id uuid not null,
  role_id uuid not null,
  assigned_by uuid references auth.users(id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (server_id, user_id, role_id),
  constraint server_member_roles_member_fk
    foreign key (server_id, user_id)
    references public.server_members(server_id, user_id)
    on delete cascade,
  constraint server_member_roles_role_fk
    foreign key (server_id, role_id)
    references public.server_roles(server_id, id)
    on delete cascade
);

create index if not exists server_member_roles_user_idx
  on public.server_member_roles(server_id, user_id);
create index if not exists server_member_roles_role_idx
  on public.server_member_roles(server_id, role_id);

alter table public.server_roles enable row level security;
alter table public.server_member_roles enable row level security;

drop policy if exists server_roles_select_member on public.server_roles;
create policy server_roles_select_member on public.server_roles
  for select to authenticated
  using (public.is_server_member(server_id));

drop policy if exists server_member_roles_select_member on public.server_member_roles;
create policy server_member_roles_select_member on public.server_member_roles
  for select to authenticated
  using (public.is_server_member(server_id));

revoke all on public.server_roles, public.server_member_roles from anon, authenticated;
grant select on public.server_roles, public.server_member_roles to authenticated;
grant all on public.server_roles, public.server_member_roles to service_role;

-- Every server receives an immutable @everyone role.
create or replace function private.ensure_server_default_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.server_roles(server_id, name, color, position, permissions, is_default, created_by)
  values (new.id, '@everyone', '#99AAB5', 0, '{}'::text[], true, new.owner_id)
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists servers_default_role on public.servers;
create trigger servers_default_role
after insert on public.servers
for each row execute function private.ensure_server_default_role();

insert into public.server_roles(server_id, name, color, position, permissions, is_default, created_by)
select s.id, '@everyone', '#99AAB5', 0, '{}'::text[], true, s.owner_id
from public.servers s
where not exists (
  select 1 from public.server_roles r where r.server_id = s.id and r.is_default
)
on conflict do nothing;

-- Return whether the authenticated member has a server-scoped permission.
create or replace function public.has_server_permission(p_server uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null then false
    when exists (
      select 1 from public.servers s
      where s.id = p_server and s.owner_id = (select auth.uid())
    ) then true
    when not public.is_server_member(p_server) then false
    else exists (
      select 1
      from public.server_roles r
      where r.server_id = p_server
        and p_permission = any(r.permissions)
        and (
          r.is_default
          or exists (
            select 1 from public.server_member_roles mr
            where mr.server_id = p_server
              and mr.user_id = (select auth.uid())
              and mr.role_id = r.id
          )
        )
    )
  end;
$$;

-- Internal helpers. Owners have a virtual rank above all configurable roles.
create or replace function private.server_role_position(p_server uuid, p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.servers s where s.id = p_server and s.owner_id = p_user)
      then 1000000
    else coalesce((
      select max(r.position)
      from public.server_member_roles mr
      join public.server_roles r on r.server_id = mr.server_id and r.id = mr.role_id
      where mr.server_id = p_server and mr.user_id = p_user
    ), 0)
  end;
$$;

create or replace function private.server_user_permissions(p_server uuid, p_user uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.servers s where s.id = p_server and s.owner_id = p_user)
      then array[
        'manage_roles','manage_channels','manage_invites','kick_members',
        'ban_members','manage_events','manage_server','view_audit_log'
      ]::text[]
    else coalesce((
      select array_agg(distinct permission)
      from (
        select unnest(r.permissions) as permission
        from public.server_roles r
        where r.server_id = p_server
          and (
            r.is_default
            or exists (
              select 1 from public.server_member_roles mr
              where mr.server_id = p_server and mr.user_id = p_user and mr.role_id = r.id
            )
          )
      ) q
    ), '{}'::text[])
  end;
$$;

revoke all on function private.ensure_server_default_role() from public, anon, authenticated;
revoke all on function private.server_role_position(uuid, uuid) from public, anon, authenticated;
revoke all on function private.server_user_permissions(uuid, uuid) from public, anon, authenticated;
revoke all on function public.has_server_permission(uuid, text) from public, anon;
grant execute on function public.has_server_permission(uuid, text) to authenticated;

-- Create a role below the actor's own highest role. The owner can create at the top.
create or replace function public.create_server_role(
  p_server uuid,
  p_name text,
  p_color text,
  p_permissions text[]
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  nm text := btrim(coalesce(p_name, ''));
  clr text := coalesce(p_color, '#99AAB5');
  perms text[] := coalesce(p_permissions, '{}'::text[]);
  actor_position integer;
  new_position integer;
  role_id uuid;
  is_owner boolean;
  allowed text[] := array[
    'manage_roles','manage_channels','manage_invites','kick_members',
    'ban_members','manage_events','manage_server','view_audit_log'
  ]::text[];
  actor_permissions text[];
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_roles') then
    raise exception 'missing_permission:manage_roles';
  end if;
  if char_length(nm) < 1 or char_length(nm) > 32 or lower(nm) = '@everyone' then
    raise exception 'invalid_role_name';
  end if;
  if clr !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'invalid_role_color'; end if;
  if cardinality(perms) > 8 or array_position(perms, null) is not null or not (perms <@ allowed) then
    raise exception 'invalid_role_permissions';
  end if;

  select s.owner_id = uid into is_owner from public.servers s where s.id = p_server;
  if not coalesce(is_owner, false) then
    actor_position := private.server_role_position(p_server, uid);
    actor_permissions := private.server_user_permissions(p_server, uid);
    if not (perms <@ actor_permissions) then
      raise exception 'role_permission_escalation';
    end if;
    if actor_position <= 0 then raise exception 'role_hierarchy_violation'; end if;
    new_position := greatest(actor_position - 1, 0);
  else
    select least(coalesce(max(position), 0) + 100, 999999)
      into new_position from public.server_roles where server_id = p_server and not is_default;
  end if;

  insert into public.server_roles(server_id, name, color, position, permissions, created_by)
  values (p_server, nm, clr, new_position, perms, uid)
  returning id into role_id;
  return role_id;
end;
$$;

create or replace function public.update_server_role(
  p_server uuid,
  p_role uuid,
  p_name text,
  p_color text,
  p_position integer,
  p_permissions text[]
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  nm text := btrim(coalesce(p_name, ''));
  clr text := coalesce(p_color, '#99AAB5');
  perms text[] := coalesce(p_permissions, '{}'::text[]);
  actor_position integer;
  target_position integer;
  is_owner boolean;
  actor_permissions text[];
  allowed text[] := array[
    'manage_roles','manage_channels','manage_invites','kick_members',
    'ban_members','manage_events','manage_server','view_audit_log'
  ]::text[];
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_roles') then
    raise exception 'missing_permission:manage_roles';
  end if;
  if char_length(nm) < 1 or char_length(nm) > 32 or lower(nm) = '@everyone' then
    raise exception 'invalid_role_name';
  end if;
  if clr !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'invalid_role_color'; end if;
  if p_position is null or p_position < 0 or p_position > 999999 then
    raise exception 'invalid_role_position';
  end if;
  if cardinality(perms) > 8 or array_position(perms, null) is not null or not (perms <@ allowed) then
    raise exception 'invalid_role_permissions';
  end if;

  select s.owner_id = uid into is_owner from public.servers s where s.id = p_server;
  select r.position into target_position
  from public.server_roles r
  where r.server_id = p_server and r.id = p_role and not r.is_default;
  if not found then raise exception 'role_not_found_or_protected'; end if;

  if not coalesce(is_owner, false) then
    actor_position := private.server_role_position(p_server, uid);
    actor_permissions := private.server_user_permissions(p_server, uid);
    if target_position >= actor_position or p_position >= actor_position then
      raise exception 'role_hierarchy_violation';
    end if;
    if exists (
      select 1
      from public.server_member_roles mr
      where mr.server_id = p_server
        and mr.role_id = p_role
        and private.server_role_position(p_server, mr.user_id) >= actor_position
    ) then
      raise exception 'role_hierarchy_violation';
    end if;
    if not (perms <@ actor_permissions) then
      raise exception 'role_permission_escalation';
    end if;
  end if;

  update public.server_roles
     set name = nm, color = clr, position = p_position,
         permissions = perms, updated_at = now()
   where server_id = p_server and id = p_role and not is_default;
  if not found then raise exception 'role_not_found_or_protected'; end if;
end;
$$;

create or replace function public.delete_server_role(p_server uuid, p_role uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  actor_position integer;
  target_position integer;
  is_owner boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_roles') then
    raise exception 'missing_permission:manage_roles';
  end if;

  select s.owner_id = uid into is_owner from public.servers s where s.id = p_server;
  select r.position into target_position
  from public.server_roles r
  where r.server_id = p_server and r.id = p_role and not r.is_default;
  if not found then raise exception 'role_not_found_or_protected'; end if;

  if not coalesce(is_owner, false) then
    actor_position := private.server_role_position(p_server, uid);
    if target_position >= actor_position then raise exception 'role_hierarchy_violation'; end if;
    if exists (
      select 1
      from public.server_member_roles mr
      where mr.server_id = p_server
        and mr.role_id = p_role
        and private.server_role_position(p_server, mr.user_id) >= actor_position
    ) then
      raise exception 'role_hierarchy_violation';
    end if;
  end if;

  delete from public.server_roles where server_id = p_server and id = p_role and not is_default;
end;
$$;

create or replace function public.assign_server_role(
  p_server uuid,
  p_user uuid,
  p_role uuid,
  p_assign boolean
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  is_owner boolean;
  actor_position integer;
  target_position integer;
  role_position integer;
  role_permissions text[];
  actor_permissions text[];
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_roles') then
    raise exception 'missing_permission:manage_roles';
  end if;

  select s.owner_id = uid into is_owner from public.servers s where s.id = p_server;
  if not exists (
    select 1 from public.server_members m
    where m.server_id = p_server and m.user_id = p_user
  ) then raise exception 'not_server_member'; end if;
  if exists (
    select 1 from public.servers s
    where s.id = p_server and s.owner_id = p_user
  ) then raise exception 'cannot_assign_owner'; end if;

  select r.position, r.permissions into role_position, role_permissions
  from public.server_roles r
  where r.server_id = p_server and r.id = p_role and not r.is_default;
  if not found then raise exception 'role_not_found_or_protected'; end if;

  if not coalesce(is_owner, false) then
    actor_position := private.server_role_position(p_server, uid);
    target_position := private.server_role_position(p_server, p_user);
    actor_permissions := private.server_user_permissions(p_server, uid);
    if target_position >= actor_position or role_position >= actor_position then
      raise exception 'role_hierarchy_violation';
    end if;
    if not (role_permissions <@ actor_permissions) then
      raise exception 'role_permission_escalation';
    end if;
  end if;

  if coalesce(p_assign, false) then
    insert into public.server_member_roles(server_id, user_id, role_id, assigned_by)
    values (p_server, p_user, p_role, uid)
    on conflict do nothing;
  else
    delete from public.server_member_roles
    where server_id = p_server and user_id = p_user and role_id = p_role;
  end if;
end;
$$;

-- Channel/category creation now uses the shared permission model.
create or replace function public.create_channel(p_server uuid, p_name text, p_kind text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_channels') then
    raise exception 'missing_permission:manage_channels';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) < 1 or char_length(btrim(p_name)) > 30 then
    raise exception 'invalid_channel_name';
  end if;
  if p_kind not in ('text', 'voice') then raise exception 'invalid_channel_kind'; end if;
  insert into public.channels(server_id, name, kind, position)
  values (p_server, btrim(p_name), p_kind,
    coalesce((select max(position) + 1 from public.channels where server_id = p_server), 0))
  returning id into cid;
  return cid;
end;
$$;

create or replace function public.create_channel(
  p_server uuid, p_name text, p_kind text, p_category uuid
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare cid uuid;
begin
  if p_category is not null and not exists (
    select 1 from public.server_categories
    where id = p_category and server_id = p_server
  ) then raise exception 'invalid_category'; end if;
  cid := public.create_channel(p_server, p_name, p_kind);
  update public.channels set category_id = p_category where id = cid and server_id = p_server;
  return cid;
end;
$$;

create or replace function public.create_server_category(p_server uuid, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  nm text := btrim(coalesce(p_name, ''));
  cid uuid;
  pos integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_channels') then
    raise exception 'missing_permission:manage_channels';
  end if;
  if char_length(nm) < 1 or char_length(nm) > 30 then raise exception 'invalid_name'; end if;
  select coalesce(max(position), -1) + 1 into pos
  from public.server_categories where server_id = p_server;
  insert into public.server_categories(server_id, name, position)
  values (p_server, nm, pos) returning id into cid;
  return cid;
end;
$$;

-- Member moderation observes both permission and role hierarchy.
create or replace function private.remove_from_server(p_server uuid, p_user uuid, p_ban boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  required_permission text := case when coalesce(p_ban, false) then 'ban_members' else 'kick_members' end;
  actor_position integer;
  target_position integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, required_permission) then
    raise exception 'missing_permission:%', required_permission;
  end if;
  if p_user = uid then raise exception 'cannot_remove_self'; end if;
  if exists (select 1 from public.servers s where s.id = p_server and s.owner_id = p_user) then
    raise exception 'cannot_remove_owner';
  end if;
  actor_position := private.server_role_position(p_server, uid);
  target_position := private.server_role_position(p_server, p_user);
  if target_position >= actor_position then raise exception 'role_hierarchy_violation'; end if;
  if not exists (
    select 1 from public.server_members m where m.server_id = p_server and m.user_id = p_user
  ) then raise exception 'not_server_member'; end if;

  delete from public.server_members where server_id = p_server and user_id = p_user;
  delete from public.voice_members
  where user_id = p_user
    and channel_id in (select c.id from public.channels c where c.server_id = p_server);
  if coalesce(p_ban, false) then
    insert into public.server_bans(server_id, user_id)
    values (p_server, p_user) on conflict do nothing;
  end if;
end;
$$;

create or replace function public.unban_member(p_server uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  actor_position integer;
  target_position integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'ban_members') then
    raise exception 'missing_permission:ban_members';
  end if;
  actor_position := private.server_role_position(p_server, uid);
  target_position := private.server_role_position(p_server, p_user);
  if target_position >= actor_position then raise exception 'role_hierarchy_violation'; end if;
  delete from public.server_bans where server_id = p_server and user_id = p_user;
end;
$$;

create or replace function public.list_bans(p_server uuid)
returns table (user_id uuid, username text, display_name text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'ban_members') then
    raise exception 'missing_permission:ban_members';
  end if;
  return query
  select b.user_id, p.username::text, p.display_name::text
  from public.server_bans b
  left join public.profiles p on p.id = b.user_id
  where b.server_id = p_server
  order by b.banned_at desc;
end;
$$;

create or replace function public.create_event(
  p_server uuid, p_title text, p_description text, p_place text, p_starts timestamptz
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  eid uuid;
  t text := btrim(coalesce(p_title, ''));
begin
  if me is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_events') then
    raise exception 'missing_permission:manage_events';
  end if;
  if char_length(t) < 2 or char_length(t) > 80 then raise exception 'invalid_title'; end if;
  if p_starts is null or p_starts < now() - interval '5 minutes' then raise exception 'past_date'; end if;
  if (select count(*) from public.server_events e where e.server_id = p_server and e.starts_at > now()) >= 25 then
    raise exception 'too_many_events';
  end if;
  insert into public.server_events(server_id, creator_id, title, description, place, starts_at)
  values (p_server, me, t, left(btrim(coalesce(p_description, '')), 500),
    left(btrim(coalesce(p_place, '')), 80), p_starts)
  returning id into eid;
  return eid;
end;
$$;

create or replace function public.delete_event(p_event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  sid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  select e.server_id into sid from public.server_events e where e.id = p_event;
  if sid is null or not public.has_server_permission(sid, 'manage_events') then
    raise exception 'missing_permission:manage_events';
  end if;
  delete from public.server_events where id = p_event;
end;
$$;

-- A ban remains effective even when a former member still holds a valid invite link.
create or replace function public.join_server_with_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $
declare
  uid uuid := auth.uid();
  inv public.server_invites%rowtype;
  n integer;
  already_member boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if p_code is null or p_code !~ '^[A-Za-z0-9]{9}
  public.update_server_role(uuid, uuid, text, text, integer, text[]),
  public.delete_server_role(uuid, uuid),
  public.assign_server_role(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.create_server_role(uuid, text, text, text[]),
  public.update_server_role(uuid, uuid, text, text, integer, text[]),
  public.delete_server_role(uuid, uuid),
  public.assign_server_role(uuid, uuid, uuid, boolean) to authenticated;

revoke all on function public.create_channel(uuid, text, text),
  public.create_channel(uuid, text, text, uuid),
  public.create_server_category(uuid, text),
  public.unban_member(uuid, uuid),
  public.list_bans(uuid),
  public.create_event(uuid, text, text, text, timestamptz),
  public.delete_event(uuid),
  private.remove_from_server(uuid, uuid, boolean) from public, anon;
grant execute on function public.create_channel(uuid, text, text),
  public.create_channel(uuid, text, text, uuid),
  public.create_server_category(uuid, text),
  public.unban_member(uuid, uuid),
  public.list_bans(uuid),
  public.create_event(uuid, text, text, text, timestamptz),
  public.delete_event(uuid) to authenticated;
revoke all on function public.kick_member(uuid, uuid), public.ban_member(uuid, uuid) from public, anon;
grant execute on function public.kick_member(uuid, uuid), public.ban_member(uuid, uuid) to authenticated;
 then
    if p_code is null or p_code !~ '^[0-9a-f]{10}
  public.update_server_role(uuid, uuid, text, text, integer, text[]),
  public.delete_server_role(uuid, uuid),
  public.assign_server_role(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.create_server_role(uuid, text, text, text[]),
  public.update_server_role(uuid, uuid, text, text, integer, text[]),
  public.delete_server_role(uuid, uuid),
  public.assign_server_role(uuid, uuid, uuid, boolean) to authenticated;

revoke all on function public.create_channel(uuid, text, text),
  public.create_channel(uuid, text, text, uuid),
  public.create_server_category(uuid, text),
  public.unban_member(uuid, uuid),
  public.list_bans(uuid),
  public.create_event(uuid, text, text, text, timestamptz),
  public.delete_event(uuid),
  private.remove_from_server(uuid, uuid, boolean) from public, anon;
grant execute on function public.create_channel(uuid, text, text),
  public.create_channel(uuid, text, text, uuid),
  public.create_server_category(uuid, text),
  public.unban_member(uuid, uuid),
  public.list_bans(uuid),
  public.create_event(uuid, text, text, text, timestamptz),
  public.delete_event(uuid) to authenticated;
revoke all on function public.kick_member(uuid, uuid), public.ban_member(uuid, uuid) from public, anon;
grant execute on function public.kick_member(uuid, uuid), public.ban_member(uuid, uuid) to authenticated;
 then raise exception 'invalid_invite'; end if;
  end if;

  select * into inv from public.server_invites where code = p_code for update;
  if not found or (inv.expires_at is not null and inv.expires_at <= now())
     or (inv.max_uses is not null and inv.uses >= inv.max_uses) then
    raise exception 'invalid_invite';
  end if;

  if exists (
    select 1 from public.server_bans b
    where b.server_id = inv.server_id and b.user_id = uid
  ) then
    raise exception 'banned';
  end if;

  select exists (
    select 1 from public.server_members m
    where m.server_id = inv.server_id and m.user_id = uid
  ) into already_member;

  if not already_member then
    select count(*) into n from public.server_members where user_id = uid;
    if n >= 20 then raise exception 'too_many_servers'; end if;
    insert into public.server_members(server_id, user_id, role)
    values (inv.server_id, uid, 'member')
    on conflict do nothing;
    update public.server_invites set uses = uses + 1 where code = inv.code;
  end if;

  return jsonb_build_object(
    'server_id', inv.server_id,
    'voice_channel_id', inv.voice_channel_id,
    'temporary_membership', inv.temporary_membership
  );
end;
$;

revoke all on function public.join_server_with_invite(text) from public, anon;
grant execute on function public.join_server_with_invite(text) to authenticated;

revoke all on function public.create_server_role(uuid, text, text, text[]),
  public.update_server_role(uuid, uuid, text, text, integer, text[]),
  public.delete_server_role(uuid, uuid),
  public.assign_server_role(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.create_server_role(uuid, text, text, text[]),
  public.update_server_role(uuid, uuid, text, text, integer, text[]),
  public.delete_server_role(uuid, uuid),
  public.assign_server_role(uuid, uuid, uuid, boolean) to authenticated;

revoke all on function public.create_channel(uuid, text, text),
  public.create_channel(uuid, text, text, uuid),
  public.create_server_category(uuid, text),
  public.unban_member(uuid, uuid),
  public.list_bans(uuid),
  public.create_event(uuid, text, text, text, timestamptz),
  public.delete_event(uuid),
  private.remove_from_server(uuid, uuid, boolean) from public, anon;
grant execute on function public.create_channel(uuid, text, text),
  public.create_channel(uuid, text, text, uuid),
  public.create_server_category(uuid, text),
  public.unban_member(uuid, uuid),
  public.list_bans(uuid),
  public.create_event(uuid, text, text, text, timestamptz),
  public.delete_event(uuid) to authenticated;
revoke all on function public.kick_member(uuid, uuid), public.ban_member(uuid, uuid) from public, anon;
grant execute on function public.kick_member(uuid, uuid), public.ban_member(uuid, uuid) to authenticated;
