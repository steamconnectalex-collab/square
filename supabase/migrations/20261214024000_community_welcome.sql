alter table private.community_guides
  add column welcome text not null default '' check (char_length(welcome)<=500),
  add column start_channel uuid references public.channels(id) on delete set null;
create index community_start_idx on private.community_guides(start_channel);

create or replace function public.community_guides() returns jsonb
language sql stable security definer set search_path=''
as $$
  select coalesce(jsonb_object_agg(g.server_id,jsonb_strip_nulls(jsonb_build_object(
    'welcome',nullif(g.welcome,''),
    'start',case when g.start_channel is not null and private.has_channel_permission(g.start_channel,'view_channel',m.user_id) then g.start_channel end,
    'rules',case when private.has_channel_permission(g.rules,'view_channel',m.user_id) then g.rules end,
    'news',case when private.has_channel_permission(g.news,'view_channel',m.user_id) then g.news end
  ))),'{}'::jsonb)
  from private.community_guides g join public.server_members m
    on m.server_id=g.server_id and m.user_id=(select auth.uid());
$$;

create function public.save_community_welcome(p_server uuid,p_rules uuid,p_news uuid,p_welcome text,p_start uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  result jsonb;
  message text:=btrim(coalesce(p_welcome,''));
begin
  -- Existing helper applies MFA, manager authorization, channel checks and audit.
  result:=public.save_community_guide(p_server,p_rules,p_news);
  if result is null then return null; end if;
  if char_length(message)>500 then raise exception 'invalid_description'; end if;
  if p_start is not null and not exists(
    select from public.channels c where c.id=p_start and c.server_id=p_server and c.kind='text'
      and private.has_channel_permission(c.id,'view_channel',auth.uid())
  ) then raise exception 'invalid_permission_scope'; end if;
  update private.community_guides set welcome=message,start_channel=p_start where server_id=p_server;
  return result || jsonb_build_object('welcome',message,'start',p_start);
end;
$$;
revoke all on function public.save_community_welcome(uuid,uuid,uuid,text,uuid) from public,anon;
grant execute on function public.save_community_welcome(uuid,uuid,uuid,text,uuid) to authenticated;
