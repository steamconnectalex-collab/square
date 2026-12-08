-- Configurable, case-sensitive 9-character server invite codes.
alter table public.server_invites
  alter column expires_at drop not null,
  alter column max_uses drop not null,
  add column if not exists voice_channel_id uuid references public.channels(id) on delete set null,
  add column if not exists temporary_membership boolean not null default false;

create or replace function public.create_invite(
  p_server uuid,
  p_voice_channel uuid,
  p_expiration_hours integer,
  p_max_uses integer,
  p_temporary boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  bytes bytea;
  code text;
  i integer;
  attempts integer := 0;
  expiry timestamptz;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if not exists (
    select 1 from public.server_members m
    where m.server_id = p_server and m.user_id = uid
  ) then raise exception 'not_member'; end if;

  if p_expiration_hours not in (6, 12, 24, 168) and p_expiration_hours is not null then
    raise exception 'invalid_expiration';
  end if;
  if p_max_uses not in (1, 20, 50, 100) and p_max_uses is not null then
    raise exception 'invalid_max_uses';
  end if;
  if p_voice_channel is not null and not exists (
    select 1 from public.channels c
    where c.id = p_voice_channel and c.server_id = p_server and c.kind = 'voice'
  ) then raise exception 'invalid_voice_channel'; end if;

  expiry := case when p_expiration_hours is null then null
                 else now() + make_interval(hours => p_expiration_hours) end;

  loop
    attempts := attempts + 1;
    bytes := extensions.gen_random_bytes(9);
    code := '';
    for i in 0..8 loop
      code := code || substr(alphabet, (get_byte(bytes, i) % 62) + 1, 1);
    end loop;
    begin
      insert into public.server_invites
        (code, server_id, created_by, expires_at, max_uses, voice_channel_id, temporary_membership)
      values
        (code, p_server, uid, expiry, p_max_uses, p_voice_channel, coalesce(p_temporary, false));
      return code;
    exception when unique_violation then
      if attempts >= 5 then raise exception 'invite_code_generation_failed'; end if;
    end;
  end loop;
end;
$$;

-- Keep the legacy one-argument RPC callable for older clients, but route it
-- through the new defaults. New clients always send the full configuration.
create or replace function public.create_invite(p_server uuid)
returns text
language sql
security definer
set search_path = ''
as $$
  select public.create_invite(p_server, null, 168, 50, false)
$$;

create or replace function public.join_server_with_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  inv public.server_invites%rowtype;
  n integer;
  already_member boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if p_code is null or p_code !~ '^[A-Za-z0-9]{9}$' then
    -- Existing 10-character lowercase hexadecimal invites remain usable until
    -- their own expiry, without weakening validation of newly generated codes.
    if p_code is null or p_code !~ '^[0-9a-f]{10}$' then raise exception 'invalid_invite'; end if;
  end if;

  select * into inv
  from public.server_invites
  where code = p_code
  for update;

  if not found or (inv.expires_at is not null and inv.expires_at <= now())
     or (inv.max_uses is not null and inv.uses >= inv.max_uses) then
    raise exception 'invalid_invite';
  end if;

  select exists (
    select 1 from public.server_members m
    where m.server_id = inv.server_id and m.user_id = uid
  ) into already_member;

  if not already_member then
    select count(*) into n from public.server_members where user_id = uid;
    if n >= 20 then raise exception 'too_many_servers'; end if;
    insert into public.server_members (server_id, user_id, role)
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
$$;

create or replace function public.join_server(p_code text)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select (public.join_server_with_invite(p_code)->>'server_id')::uuid
$$;

revoke all on function public.create_invite(uuid, uuid, integer, integer, boolean),
  public.create_invite(uuid), public.join_server_with_invite(text), public.join_server(text)
  from public, anon;
grant execute on function public.create_invite(uuid, uuid, integer, integer, boolean),
  public.create_invite(uuid), public.join_server_with_invite(text), public.join_server(text)
  to authenticated;

-- Temporary membership is meaningful only for invitations that target a voice room.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'temporary_invite_requires_voice'
      and conrelid = 'public.server_invites'::regclass
  ) then
    alter table public.server_invites
      add constraint temporary_invite_requires_voice
      check (not temporary_membership or voice_channel_id is not null);
  end if;
end;
$$;
