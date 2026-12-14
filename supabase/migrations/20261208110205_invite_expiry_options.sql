-- Automatic server links expire after one hour; edited links can last up to 30 days.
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

  if p_expiration_hours not in (1, 6, 12, 24, 168, 720) and p_expiration_hours is not null then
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
