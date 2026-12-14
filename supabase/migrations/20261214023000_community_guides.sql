create table private.community_guides (
  server_id uuid primary key references public.servers(id) on delete cascade,
  rules uuid not null references public.channels(id) on delete cascade,
  news uuid not null references public.channels(id) on delete cascade
);
create index community_rules_idx on private.community_guides(rules);
create index community_news_idx on private.community_guides(news);
alter table private.community_guides enable row level security;
revoke all on private.community_guides from public,anon,authenticated;

create function public.community_guides() returns jsonb
language sql stable security definer set search_path=''
as $$
  select coalesce(jsonb_object_agg(g.server_id,jsonb_strip_nulls(jsonb_build_object(
    'rules',case when private.has_channel_permission(g.rules,'view_channel',m.user_id) then g.rules end,
    'news',case when private.has_channel_permission(g.news,'view_channel',m.user_id) then g.news end
  ))),'{}'::jsonb)
  from private.community_guides g join public.server_members m
    on m.server_id=g.server_id and m.user_id=(select auth.uid());
$$;

create function public.save_community_guide(p_server uuid,p_rules uuid,p_news uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  target uuid;
  result jsonb;
begin
  perform private.assert_aal2();
  if auth.uid() is null or public.has_server_permission(p_server,'manage_server') is not true then
    raise exception 'missing_permission:manage_server';
  end if;
  if p_rules is null and p_news is null then
    delete from private.community_guides where server_id=p_server;
    if not found then return null; end if;
  else
    foreach target in array array[p_rules,p_news] loop
      if not exists(select from public.channels c where c.server_id=p_server and c.id=target
          and c.kind='text' and private.has_channel_permission(c.id,'view_channel',auth.uid()))
        then raise exception 'invalid_permission_scope'; end if;
    end loop;
    insert into private.community_guides(server_id,rules,news) values(p_server,p_rules,p_news)
      on conflict(server_id) do update set rules=excluded.rules, news=excluded.news;
    result:=jsonb_build_object('rules',p_rules,'news',p_news);
  end if;
  insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
    values(p_server,auth.uid(),'server.updated',p_server,'Comunidade',
      jsonb_build_object('community',case when result is null then 'off' else 'on' end));
  return result;
end;
$$;
revoke all on function public.community_guides(),public.save_community_guide(uuid,uuid,uuid) from public,anon;
grant execute on function public.community_guides(),public.save_community_guide(uuid,uuid,uuid) to authenticated;
