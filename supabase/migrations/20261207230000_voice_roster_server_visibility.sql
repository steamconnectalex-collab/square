-- Allow members of a server to see the live roster of its voice channels.
-- Keep this separate from private.is_channel_member(), which protects text and DM privacy.
create or replace function private.is_voice_channel_member(p_channel uuid)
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
      and c.kind = 'voice'
      and m.user_id = (select auth.uid())
  );
$function$;

revoke all on function private.is_voice_channel_member(uuid) from public, anon;
grant execute on function private.is_voice_channel_member(uuid) to authenticated;

drop policy if exists voice_members_select on public.voice_members;
create policy voice_members_select
  on public.voice_members
  for select
  to authenticated
  using (private.is_voice_channel_member(channel_id));
