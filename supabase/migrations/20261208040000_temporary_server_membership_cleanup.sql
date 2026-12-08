-- Persist temporary server membership and remove it on an intentional voice disconnect.
alter table public.server_members
  add column if not exists temporary_membership boolean not null default false;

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
    if p_code is null or p_code !~ '^[0-9a-f]{10}$' then raise exception 'invalid_invite'; end if;
  end if;

  select * into inv from public.server_invites where code = p_code for update;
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
    insert into public.server_members (server_id, user_id, role, temporary_membership)
    values (inv.server_id, uid, 'member', coalesce(inv.temporary_membership, false))
    on conflict do nothing;
    update public.server_invites set uses = uses + 1 where code = inv.code;
  end if;

  return jsonb_build_object(
    'server_id', inv.server_id,
    'voice_channel_id', inv.voice_channel_id,
    'temporary_membership', coalesce(inv.temporary_membership, false)
  );
end;
$$;

create or replace function private.aal2_impl__voice_leave_session(p_session uuid, p_remove_temporary boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  uid uuid := auth.uid();
  sid uuid;
begin
  select c.server_id into sid
  from public.voice_members vm
  join public.channels c on c.id = vm.channel_id
  where vm.user_id = uid and vm.session_id = p_session;

  delete from public.voice_members
  where user_id = uid and session_id = p_session;

  if coalesce(p_remove_temporary, false) and sid is not null then
    delete from public.server_members
    where server_id = sid and user_id = uid
      and temporary_membership = true and role = 'member';
  end if;
end;
$function$;

-- Preserve the one-argument RPC for older clients. New clients pass the
-- explicit cleanup flag so channel switches and device handoffs retain access.
create or replace function private.aal2_impl__voice_leave_session(p_session uuid)
returns void
language sql
security definer
set search_path = ''
as $function$
  select private.aal2_impl__voice_leave_session(p_session, false);
$function$;

create or replace function public.voice_leave_session(p_session uuid, p_remove_temporary boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  perform private.aal2_impl__voice_leave_session(p_session, p_remove_temporary);
end;
$function$;

revoke all on function private.aal2_impl__voice_leave_session(uuid, boolean) from public, anon, authenticated;
grant execute on function private.aal2_impl__voice_leave_session(uuid, boolean) to service_role;
revoke all on function public.voice_leave_session(uuid, boolean) from public, anon;
grant execute on function public.voice_leave_session(uuid, boolean) to authenticated;
