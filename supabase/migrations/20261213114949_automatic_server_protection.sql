create table private.server_guard (
  server_id uuid primary key references public.servers(id) on delete cascade,
  links boolean not null default true,
  repeats boolean not null default true,
  mentions boolean not null default true,
  surge boolean not null default true,
  pause_until timestamptz,
  arrivals timestamptz[] not null default '{}'
);
alter table private.server_guard enable row level security;
revoke all on private.server_guard from public,anon,authenticated;

create function public.server_guard_settings(p_server uuid,p_changes jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g private.server_guard%rowtype;
begin
  perform private.assert_aal2();
  if auth.uid() is null or not coalesce(public.has_server_permission(p_server,'manage_server'),false)
    then raise exception 'missing_permission:manage_server'; end if;
  if p_changes is not null then
    if jsonb_typeof(p_changes)<>'object' or p_changes-array['links','repeats','mentions','surge','pause']<>'{}'::jsonb
      or exists(select from jsonb_each(p_changes) where jsonb_typeof(value)<>'boolean')
      then raise exception 'invalid_settings'; end if;
    insert into private.server_guard(server_id) values(p_server) on conflict do nothing;
    update private.server_guard set
      links=coalesce((p_changes->>'links')::boolean,links),
      repeats=coalesce((p_changes->>'repeats')::boolean,repeats),
      mentions=coalesce((p_changes->>'mentions')::boolean,mentions),
      surge=coalesce((p_changes->>'surge')::boolean,surge),
      arrivals=case when p_changes ? 'pause' or p_changes->>'surge'='false' then '{}' else arrivals end,
      pause_until=case when not (p_changes ? 'pause') then pause_until
        when (p_changes->>'pause')::boolean then clock_timestamp()+interval '15 minutes' else null end
    where server_id=p_server;
    insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
    values(p_server,auth.uid(),'server.updated',p_server,'Proteção automática',jsonb_build_object('guard',p_changes));
  end if;
  select * into g from private.server_guard where server_id=p_server;
  return jsonb_build_object('links',coalesce(g.links,true),'repeats',coalesce(g.repeats,true),'mentions',coalesce(g.mentions,true),
    'surge',coalesce(g.surge,true),'pause_until',case when g.pause_until>now() then g.pause_until end);
end $$;
revoke all on function public.server_guard_settings(uuid,jsonb) from public,anon;
grant execute on function public.server_guard_settings(uuid,jsonb) to authenticated;

-- AFTER INSERT excludes existing memberships and rolls back invite consumption on rejection.
create function private.guard_arrival() returns trigger language plpgsql security definer set search_path='' as $$
declare g private.server_guard%rowtype; recent timestamptz[]; ts timestamptz;
begin
  if new.role='owner' then return new; end if;
  insert into private.server_guard(server_id) values(new.server_id) on conflict do nothing;
  select * into g from private.server_guard where server_id=new.server_id for update;
  ts:=clock_timestamp();
  if g.pause_until>ts then raise exception 'guard_paused'; end if;
  if not g.surge then return new; end if;
  recent:=array(select x from unnest(g.arrivals) x where x>ts-interval '30 seconds');
  if cardinality(recent)>=10 then raise exception 'guard_surge'; end if;
  update private.server_guard set arrivals=array_append(recent,ts) where server_id=new.server_id;
  return new;
end $$;
create trigger guard_arrival after insert on public.server_members for each row execute function private.guard_arrival();

create function private.guard_message() returns trigger language plpgsql security definer set search_path='' as $$
declare s uuid; g private.server_guard%rowtype; normalized text;
begin
  if new.content is null or new.content='' then return new; end if;
  select server_id into s from public.channels where id=new.channel_id and kind='text';
  if s is null then return new; end if;
  select * into g from private.server_guard where server_id=s;
  if coalesce(g.mentions,true) and (select count(*) from regexp_matches(new.content,'(^|[^[:alnum:]_])@[[:alnum:]_]+','g'))>=6
    then raise exception 'guard_mentions'; end if;
  if coalesce(g.links,true) and new.content ~* '(https?://|www[.])'
    and exists(select from public.server_members where server_id=s and user_id=new.author_id
      and role<>'owner' and joined_at>clock_timestamp()-interval '10 minutes') then
    perform pg_advisory_xact_lock(hashtextextended(s::text||new.author_id::text,1));
    if exists(select 1 from public.messages m join public.channels c on c.id=m.channel_id
        where c.server_id=s and m.author_id=new.author_id and m.created_at>clock_timestamp()-interval '1 minute'
        and m.id is distinct from new.id and m.content ~* '(https?://|www[.])' offset 1)
      then raise exception 'guard_links'; end if;
  end if;
  normalized:=lower(btrim(regexp_replace(new.content,'[[:space:]]+',' ','g')));
  if coalesce(g.repeats,true) and normalized<>'' then
    perform pg_advisory_xact_lock(hashtextextended(s::text||new.author_id::text,1));
    if exists(select 1 from public.messages m join public.channels c on c.id=m.channel_id
      where c.server_id=s and m.author_id=new.author_id and m.created_at>clock_timestamp()-interval '30 seconds'
      and m.id is distinct from new.id
      and lower(btrim(regexp_replace(m.content,'[[:space:]]+',' ','g')))=normalized offset 1)
      then raise exception 'guard_repeats'; end if;
  end if;
  return new;
end $$;
create trigger guard_message before insert or update of content on public.messages for each row execute function private.guard_message();
revoke all on function private.guard_message(),private.guard_arrival() from public,anon,authenticated;
