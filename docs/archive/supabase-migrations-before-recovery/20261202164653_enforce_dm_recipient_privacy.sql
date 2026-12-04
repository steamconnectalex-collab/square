-- Enforce the recipient's current per-server DM permission for pending DM requests.
-- Existing accepted conversations remain available; pending senders cannot continue
-- messaging after the recipient disables DMs for their shared server.
begin;

create or replace function private.dm_request_recipient_allows(p_sender uuid, p_recipient uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.server_members sender_member
    join public.server_members recipient_member
      on recipient_member.server_id = sender_member.server_id
    join public.profiles recipient
      on recipient.id = p_recipient
    where sender_member.user_id = p_sender
      and recipient_member.user_id = p_recipient
      and coalesce(
        recipient.settings->'dm_over'->sender_member.server_id::text->>'allow',
        recipient.settings->>'dm_allow',
        'true'
      ) <> 'false'
  )
$function$;

revoke all on function private.dm_request_recipient_allows(uuid, uuid) from public, anon, authenticated;
grant execute on function private.dm_request_recipient_allows(uuid, uuid) to authenticated, service_role;

create or replace function private.can_post(p_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.channels c
    join public.server_members m on m.server_id = c.server_id
    where c.id = p_channel
      and c.kind = 'text'
      and m.user_id = (select auth.uid())
  )
  or exists (
    select 1
    from public.dm_members sender_member
    join public.dm_members recipient_member
      on recipient_member.channel_id = sender_member.channel_id
     and recipient_member.user_id <> sender_member.user_id
    where sender_member.channel_id = p_channel
      and sender_member.user_id = (select auth.uid())
      and private.dm_allowed(sender_member.user_id, recipient_member.user_id)
      and (
        recipient_member.state <> 'request'
        or private.dm_request_recipient_allows(sender_member.user_id, recipient_member.user_id)
      )
  )
$function$;

revoke all on function private.can_post(uuid) from public, anon;
grant execute on function private.can_post(uuid) to authenticated, service_role;

commit;
