-- Production-safe adaptation: ensure DM channel visibility requires an allowed counterpart.
-- This does not import the integration-only AAL2 implementation layer.
begin;

create or replace function private.is_dm_member(p_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.dm_members d
    join public.dm_members other_member
      on other_member.channel_id = d.channel_id
     and other_member.user_id <> d.user_id
    where d.channel_id = p_channel
      and d.user_id = (select auth.uid())
      and private.dm_allowed(d.user_id, other_member.user_id)
  )
$function$;

commit;
