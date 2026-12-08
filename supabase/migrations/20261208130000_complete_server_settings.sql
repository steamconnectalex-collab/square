-- Complete server settings, media, previews and the role hierarchy.
-- Additive only: existing server settings and role RPCs remain backwards compatible.

alter table public.servers
  add column if not exists icon_path text,
  add column if not exists banner_path text,
  add column if not exists accent_color text not null default '#6E5BE0',
  add column if not exists gradient_start text not null default '#D9CDF2',
  add column if not exists gradient_end text not null default '#9D8CCF',
  add column if not exists tags text[] not null default '{}'::text[],
  add column if not exists games text[] not null default '{}'::text[];

alter table public.servers
  drop constraint if exists servers_icon_path_length,
  add constraint servers_icon_path_length check (icon_path is null or char_length(icon_path) <= 240),
  drop constraint if exists servers_banner_path_length,
  add constraint servers_banner_path_length check (banner_path is null or char_length(banner_path) <= 240),
  drop constraint if exists servers_accent_color_format,
  add constraint servers_accent_color_format check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  drop constraint if exists servers_gradient_start_format,
  add constraint servers_gradient_start_format check (gradient_start ~ '^#[0-9A-Fa-f]{6}$'),
  drop constraint if exists servers_gradient_end_format,
  add constraint servers_gradient_end_format check (gradient_end ~ '^#[0-9A-Fa-f]{6}$'),
  drop constraint if exists servers_tags_count,
  add constraint servers_tags_count check (cardinality(tags) <= 12),
  drop constraint if exists servers_games_count,
  add constraint servers_games_count check (cardinality(games) <= 20);

alter table public.server_roles
  add column if not exists style text not null default 'solid',
  add column if not exists icon text not null default '',
  add column if not exists gradient_start text not null default '#D9CDF2',
  add column if not exists gradient_end text not null default '#9D8CCF';

-- The existing tables use column-level grants, so new columns need explicit exposure to the authenticated Data API.
grant select (icon_path, banner_path, accent_color, gradient_start, gradient_end, tags, games)
  on public.servers to authenticated;
grant select (style, icon, gradient_start, gradient_end)
  on public.server_roles to authenticated;

alter table public.server_roles
  drop constraint if exists server_roles_style_valid,
  add constraint server_roles_style_valid check (style in ('solid','gradient','outline','soft')),
  drop constraint if exists server_roles_icon_length,
  add constraint server_roles_icon_length check (char_length(icon) <= 12),
  drop constraint if exists server_roles_gradient_start_format,
  add constraint server_roles_gradient_start_format check (gradient_start ~ '^#[0-9A-Fa-f]{6}$'),
  drop constraint if exists server_roles_gradient_end_format,
  add constraint server_roles_gradient_end_format check (gradient_end ~ '^#[0-9A-Fa-f]{6}$');

-- Expand the existing role permission whitelist by a single elevated capability.
do $$
declare c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.server_roles'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%permissions%'
      and pg_get_constraintdef(oid) ilike '%cardinality%'
  loop
    execute format('alter table public.server_roles drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table public.server_roles
  add constraint server_roles_permissions_check
  check (
    cardinality(permissions) <= 9
    and permissions <@ array[
      'manage_roles','manage_channels','manage_invites','kick_members',
      'ban_members','manage_events','manage_server','view_audit_log',
      'administrator'
    ]::text[]
  );

-- Public media is readable by anyone, but uploads/deletes require server management.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'server-assets',
  'server-assets',
  true,
  8388608,
  array['image/jpeg','image/png','image/webp','image/gif']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists server_assets_insert_manager on storage.objects;
create policy server_assets_insert_manager
on storage.objects for insert to authenticated
with check (
  bucket_id = 'server-assets'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists (
    select 1 from public.servers s
    where s.id::text = (storage.foldername(name))[1]
      and (s.owner_id = (select auth.uid()) or public.has_server_permission(s.id, 'manage_server'))
  )
);

drop policy if exists server_assets_delete_manager on storage.objects;
create policy server_assets_delete_manager
on storage.objects for delete to authenticated
using (
  bucket_id = 'server-assets'
  and exists (
    select 1 from public.servers s
    where s.id::text = (storage.foldername(name))[1]
      and (s.owner_id = (select auth.uid()) or public.has_server_permission(s.id, 'manage_server'))
  )
);

-- An administrator role is a true backend super-permission inside its server.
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
    when exists (
      select 1
      from public.server_roles r
      where r.server_id = p_server
        and 'administrator' = any(r.permissions)
        and (
          r.is_default
          or exists (
            select 1 from public.server_member_roles mr
            where mr.server_id = p_server
              and mr.user_id = (select auth.uid())
              and mr.role_id = r.id
          )
        )
    ) then true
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
        'ban_members','manage_events','manage_server','view_audit_log',
        'administrator'
      ]::text[]
    when exists (
      select 1
      from public.server_roles r
      where r.server_id = p_server
        and 'administrator' = any(r.permissions)
        and (
          r.is_default
          or exists (
            select 1 from public.server_member_roles mr
            where mr.server_id = p_server and mr.user_id = p_user and mr.role_id = r.id
          )
        )
    ) then array[
      'manage_roles','manage_channels','manage_invites','kick_members',
      'ban_members','manage_events','manage_server','view_audit_log',
      'administrator'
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

  -- Administrators and channel managers cannot be locked out by local overrides.
  if public.has_server_permission(v_server, 'administrator') then return true; end if;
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

-- Persist server identity and discovery metadata in one owner/manager-authorized transaction.
create or replace function public.update_server_profile(
  p_server uuid,
  p_name text,
  p_description text,
  p_is_public boolean,
  p_icon_path text,
  p_banner_path text,
  p_accent_color text,
  p_gradient_start text,
  p_gradient_end text,
  p_tags text[],
  p_games text[]
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  nm text := btrim(coalesce(p_name, ''));
  descr text := btrim(coalesce(p_description, ''));
  v_tags text[] := coalesce(p_tags, '{}'::text[]);
  v_games text[] := coalesce(p_games, '{}'::text[]);
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_server') then
    raise exception 'missing_permission:manage_server';
  end if;
  if char_length(nm) < 2 or char_length(nm) > 40 then raise exception 'invalid_server_name'; end if;
  if char_length(descr) > 500 then raise exception 'description_too_long'; end if;
  if p_is_public is null then raise exception 'invalid_visibility'; end if;
  if p_accent_color !~ '^#[0-9A-Fa-f]{6}$'
     or p_gradient_start !~ '^#[0-9A-Fa-f]{6}$'
     or p_gradient_end !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'invalid_server_colors';
  end if;
  if cardinality(v_tags) > 12 or exists (
    select 1 from unnest(v_tags) item
    where char_length(btrim(item)) < 1 or char_length(btrim(item)) > 32
  ) then raise exception 'invalid_server_tags'; end if;
  if cardinality(v_games) > 20 or exists (
    select 1 from unnest(v_games) item
    where char_length(btrim(item)) < 1 or char_length(btrim(item)) > 48
  ) then raise exception 'invalid_server_games'; end if;

  if p_icon_path is not null and not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'server-assets'
      and o.name = p_icon_path
      and split_part(o.name, '/', 1) = p_server::text
  ) then raise exception 'invalid_server_icon_path'; end if;
  if p_banner_path is not null and not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'server-assets'
      and o.name = p_banner_path
      and split_part(o.name, '/', 1) = p_server::text
  ) then raise exception 'invalid_server_banner_path'; end if;

  update public.servers
     set name = nm,
         description = descr,
         is_public = p_is_public,
         icon_path = p_icon_path,
         banner_path = p_banner_path,
         accent_color = p_accent_color,
         gradient_start = p_gradient_start,
         gradient_end = p_gradient_end,
         tags = v_tags,
         games = v_games,
         updated_at = now()
   where id = p_server
     and (owner_id = uid or public.has_server_permission(id, 'manage_server'));
  if not found then raise exception 'not_server_manager'; end if;
end;
$$;

-- Rich role editing keeps the existing authorization/hierarchy checks as the source of truth.
create or replace function public.create_server_role_full(
  p_server uuid,
  p_name text,
  p_color text,
  p_permissions text[],
  p_style text,
  p_icon text,
  p_gradient_start text,
  p_gradient_end text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  role_id uuid;
  base_permissions text[] := array(
    select x from unnest(coalesce(p_permissions, '{}'::text[])) x where x <> 'administrator'
  );
begin
  if 'administrator' = any(coalesce(p_permissions, '{}'::text[]))
     and not public.has_server_permission(p_server, 'administrator') then
    raise exception 'role_permission_escalation';
  end if;
  if p_style not in ('solid','gradient','outline','soft') then raise exception 'invalid_role_style'; end if;
  if char_length(coalesce(p_icon, '')) > 12 then raise exception 'invalid_role_icon'; end if;
  if p_gradient_start !~ '^#[0-9A-Fa-f]{6}$' or p_gradient_end !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'invalid_role_gradient';
  end if;
  role_id := public.create_server_role(p_server, p_name, p_color, base_permissions);
  update public.server_roles
     set permissions = coalesce(p_permissions, '{}'::text[]),
         style = p_style, icon = coalesce(p_icon, ''),
         gradient_start = p_gradient_start, gradient_end = p_gradient_end,
         updated_at = now()
   where server_id = p_server and id = role_id;
  return role_id;
end;
$$;

create or replace function public.update_server_role_full(
  p_server uuid,
  p_role uuid,
  p_name text,
  p_color text,
  p_position integer,
  p_permissions text[],
  p_style text,
  p_icon text,
  p_gradient_start text,
  p_gradient_end text
) returns void
language plpgsql
security definer
set search_path = ''
as $
declare
  base_permissions text[] := array(
    select x from unnest(coalesce(p_permissions, '{}'::text[])) x where x <> 'administrator'
  );
begin
  if 'administrator' = any(coalesce(p_permissions, '{}'::text[]))
     and not public.has_server_permission(p_server, 'administrator') then
    raise exception 'role_permission_escalation';
  end if;
  if p_style not in ('solid','gradient','outline','soft') then raise exception 'invalid_role_style'; end if;
  if char_length(coalesce(p_icon, '')) > 12 then raise exception 'invalid_role_icon'; end if;
  if p_gradient_start !~ '^#[0-9A-Fa-f]{6}
         gradient_start = p_gradient_start, gradient_end = p_gradient_end,
         updated_at = now()
   where server_id = p_server and id = p_role and not is_default;
  if not found then raise exception 'role_not_found_or_protected'; end if;
end;
$$;

-- Replace the complete editable order atomically; hierarchy boundaries are never crossed.
create or replace function public.reorder_server_roles(p_server uuid, p_role_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  is_owner boolean;
  actor_position integer;
  expected_count integer;
  supplied_count integer;
  i integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_roles') then
    raise exception 'missing_permission:manage_roles';
  end if;
  select s.owner_id = uid into is_owner from public.servers s where s.id = p_server;
  if not found then raise exception 'server_not_found'; end if;
  actor_position := private.server_role_position(p_server, uid);

  select count(*) into expected_count
  from public.server_roles r
  where r.server_id = p_server and not r.is_default
    and (coalesce(is_owner, false) or r.position < actor_position);

  supplied_count := coalesce(cardinality(p_role_ids), 0);
  if supplied_count <> expected_count
     or (select count(distinct x) from unnest(coalesce(p_role_ids, '{}'::uuid[])) x) <> supplied_count then
    raise exception 'invalid_role_order';
  end if;
  if exists (
    select 1
    from unnest(coalesce(p_role_ids, '{}'::uuid[])) x
    left join public.server_roles r on r.id = x and r.server_id = p_server and not r.is_default
    where r.id is null
       or (not coalesce(is_owner, false) and r.position >= actor_position)
  ) then raise exception 'role_hierarchy_violation'; end if;
  if not coalesce(is_owner, false) and exists (
    select 1
    from unnest(coalesce(p_role_ids, '{}'::uuid[])) x
    join public.server_member_roles mr on mr.server_id = p_server and mr.role_id = x
    where private.server_role_position(p_server, mr.user_id) >= actor_position
  ) then raise exception 'role_hierarchy_violation'; end if;

  for i in 1..supplied_count loop
    update public.server_roles
       set position = case when coalesce(is_owner, false) then 999999 - i else actor_position - i end,
           updated_at = now()
     where server_id = p_server and id = p_role_ids[i] and not is_default;
  end loop;
end;
$$;

revoke all on function public.update_server_profile(uuid,text,text,boolean,text,text,text,text,text,text[],text[]) from public, anon;
revoke all on function public.create_server_role_full(uuid,text,text,text[],text,text,text,text) from public, anon;
revoke all on function public.update_server_role_full(uuid,uuid,text,text,integer,text[],text,text,text,text) from public, anon;
revoke all on function public.reorder_server_roles(uuid,uuid[]) from public, anon;

grant execute on function public.update_server_profile(uuid,text,text,boolean,text,text,text,text,text,text[],text[]) to authenticated;
grant execute on function public.create_server_role_full(uuid,text,text,text[],text,text,text,text) to authenticated;
grant execute on function public.update_server_role_full(uuid,uuid,text,text,integer,text[],text,text,text,text) to authenticated;
grant execute on function public.reorder_server_roles(uuid,uuid[]) to authenticated;

revoke all on function public.has_server_permission(uuid,text) from public, anon;
grant execute on function public.has_server_permission(uuid,text) to authenticated;
revoke all on function private.server_user_permissions(uuid,uuid) from public, anon, authenticated;
revoke all on function private.has_channel_permission(uuid,text,uuid) from public, anon, authenticated;
 or p_gradient_end !~ '^#[0-9A-Fa-f]{6}
         gradient_start = p_gradient_start, gradient_end = p_gradient_end,
         updated_at = now()
   where server_id = p_server and id = p_role and not is_default;
  if not found then raise exception 'role_not_found_or_protected'; end if;
end;
$$;

-- Replace the complete editable order atomically; hierarchy boundaries are never crossed.
create or replace function public.reorder_server_roles(p_server uuid, p_role_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  is_owner boolean;
  actor_position integer;
  expected_count integer;
  supplied_count integer;
  i integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_roles') then
    raise exception 'missing_permission:manage_roles';
  end if;
  select s.owner_id = uid into is_owner from public.servers s where s.id = p_server;
  if not found then raise exception 'server_not_found'; end if;
  actor_position := private.server_role_position(p_server, uid);

  select count(*) into expected_count
  from public.server_roles r
  where r.server_id = p_server and not r.is_default
    and (coalesce(is_owner, false) or r.position < actor_position);

  supplied_count := coalesce(cardinality(p_role_ids), 0);
  if supplied_count <> expected_count
     or (select count(distinct x) from unnest(coalesce(p_role_ids, '{}'::uuid[])) x) <> supplied_count then
    raise exception 'invalid_role_order';
  end if;
  if exists (
    select 1
    from unnest(coalesce(p_role_ids, '{}'::uuid[])) x
    left join public.server_roles r on r.id = x and r.server_id = p_server and not r.is_default
    where r.id is null
       or (not coalesce(is_owner, false) and r.position >= actor_position)
  ) then raise exception 'role_hierarchy_violation'; end if;
  if not coalesce(is_owner, false) and exists (
    select 1
    from unnest(coalesce(p_role_ids, '{}'::uuid[])) x
    join public.server_member_roles mr on mr.server_id = p_server and mr.role_id = x
    where private.server_role_position(p_server, mr.user_id) >= actor_position
  ) then raise exception 'role_hierarchy_violation'; end if;

  for i in 1..supplied_count loop
    update public.server_roles
       set position = case when coalesce(is_owner, false) then 999999 - i else actor_position - i end,
           updated_at = now()
     where server_id = p_server and id = p_role_ids[i] and not is_default;
  end loop;
end;
$$;

revoke all on function public.update_server_profile(uuid,text,text,boolean,text,text,text,text,text,text[],text[]) from public, anon;
revoke all on function public.create_server_role_full(uuid,text,text,text[],text,text,text,text) from public, anon;
revoke all on function public.update_server_role_full(uuid,uuid,text,text,integer,text[],text,text,text,text) from public, anon;
revoke all on function public.reorder_server_roles(uuid,uuid[]) from public, anon;

grant execute on function public.update_server_profile(uuid,text,text,boolean,text,text,text,text,text,text[],text[]) to authenticated;
grant execute on function public.create_server_role_full(uuid,text,text,text[],text,text,text,text) to authenticated;
grant execute on function public.update_server_role_full(uuid,uuid,text,text,integer,text[],text,text,text,text) to authenticated;
grant execute on function public.reorder_server_roles(uuid,uuid[]) to authenticated;

revoke all on function public.has_server_permission(uuid,text) from public, anon;
grant execute on function public.has_server_permission(uuid,text) to authenticated;
revoke all on function private.server_user_permissions(uuid,uuid) from public, anon, authenticated;
revoke all on function private.has_channel_permission(uuid,text,uuid) from public, anon, authenticated;
 then
    raise exception 'invalid_role_gradient';
  end if;
  perform public.update_server_role(p_server, p_role, p_name, p_color, p_position, base_permissions);
  update public.server_roles
     set permissions = coalesce(p_permissions, '{}'::text[]),
         style = p_style, icon = coalesce(p_icon, ''),
         gradient_start = p_gradient_start, gradient_end = p_gradient_end,
         updated_at = now()
   where server_id = p_server and id = p_role and not is_default;
  if not found then raise exception 'role_not_found_or_protected'; end if;
end;
$$;

-- Replace the complete editable order atomically; hierarchy boundaries are never crossed.
create or replace function public.reorder_server_roles(p_server uuid, p_role_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  is_owner boolean;
  actor_position integer;
  expected_count integer;
  supplied_count integer;
  i integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not public.has_server_permission(p_server, 'manage_roles') then
    raise exception 'missing_permission:manage_roles';
  end if;
  select s.owner_id = uid into is_owner from public.servers s where s.id = p_server;
  if not found then raise exception 'server_not_found'; end if;
  actor_position := private.server_role_position(p_server, uid);

  select count(*) into expected_count
  from public.server_roles r
  where r.server_id = p_server and not r.is_default
    and (coalesce(is_owner, false) or r.position < actor_position);

  supplied_count := coalesce(cardinality(p_role_ids), 0);
  if supplied_count <> expected_count
     or (select count(distinct x) from unnest(coalesce(p_role_ids, '{}'::uuid[])) x) <> supplied_count then
    raise exception 'invalid_role_order';
  end if;
  if exists (
    select 1
    from unnest(coalesce(p_role_ids, '{}'::uuid[])) x
    left join public.server_roles r on r.id = x and r.server_id = p_server and not r.is_default
    where r.id is null
       or (not coalesce(is_owner, false) and r.position >= actor_position)
  ) then raise exception 'role_hierarchy_violation'; end if;
  if not coalesce(is_owner, false) and exists (
    select 1
    from unnest(coalesce(p_role_ids, '{}'::uuid[])) x
    join public.server_member_roles mr on mr.server_id = p_server and mr.role_id = x
    where private.server_role_position(p_server, mr.user_id) >= actor_position
  ) then raise exception 'role_hierarchy_violation'; end if;

  for i in 1..supplied_count loop
    update public.server_roles
       set position = case when coalesce(is_owner, false) then 999999 - i else actor_position - i end,
           updated_at = now()
     where server_id = p_server and id = p_role_ids[i] and not is_default;
  end loop;
end;
$$;

revoke all on function public.update_server_profile(uuid,text,text,boolean,text,text,text,text,text,text[],text[]) from public, anon;
revoke all on function public.create_server_role_full(uuid,text,text,text[],text,text,text,text) from public, anon;
revoke all on function public.update_server_role_full(uuid,uuid,text,text,integer,text[],text,text,text,text) from public, anon;
revoke all on function public.reorder_server_roles(uuid,uuid[]) from public, anon;

grant execute on function public.update_server_profile(uuid,text,text,boolean,text,text,text,text,text,text[],text[]) to authenticated;
grant execute on function public.create_server_role_full(uuid,text,text,text[],text,text,text,text) to authenticated;
grant execute on function public.update_server_role_full(uuid,uuid,text,text,integer,text[],text,text,text,text) to authenticated;
grant execute on function public.reorder_server_roles(uuid,uuid[]) to authenticated;

revoke all on function public.has_server_permission(uuid,text) from public, anon;
grant execute on function public.has_server_permission(uuid,text) to authenticated;
revoke all on function private.server_user_permissions(uuid,uuid) from public, anon, authenticated;
revoke all on function private.has_channel_permission(uuid,text,uuid) from public, anon, authenticated;
