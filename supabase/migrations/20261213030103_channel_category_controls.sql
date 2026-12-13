alter table public.channels
  add column description text not null default '' check(char_length(description)<=300),
  add column icon text not null default '' check(char_length(icon)<=12),
  add column slow_seconds integer not null default 0 check(slow_seconds between 0 and 21600),
  add column voice_limit integer not null default 10 check(voice_limit between 1 and 10);
alter table public.server_categories
  add column description text not null default '' check(char_length(description)<=300),
  add column icon text not null default '' check(char_length(icon)<=12);

-- Serialize concurrent sends from the same account, including separate devices.
create or replace function private.enforce_channel_limits()
returns trigger language plpgsql security definer set search_path='' as $$
declare n integer;
begin
  if tg_table_name='messages' then
    select slow_seconds into n from public.channels where id=new.channel_id and kind='text';
    if n>0 then
      perform pg_advisory_xact_lock(hashtextextended(new.channel_id::text||new.author_id::text,0));
      if exists(select from public.messages where channel_id=new.channel_id and author_id=new.author_id
          and created_at>clock_timestamp()-make_interval(secs=>n)) then raise exception 'channel_slow_mode'; end if;
    end if;
  else
    if tg_op='UPDATE' and old.channel_id=new.channel_id and old.seen_at>now()-interval '45 seconds' then return new; end if;
    perform pg_advisory_xact_lock(hashtextextended('shiqi:voice:channel:'||new.channel_id::text,0));
    select voice_limit into n from public.channels where id=new.channel_id and kind='voice';
    if (select count(*) from public.voice_members where channel_id=new.channel_id and user_id<>new.user_id
      and seen_at>now()-interval '45 seconds')>=n then raise exception 'channel_voice_limit'; end if;
  end if;
  return new;
end $$;
revoke all on function private.enforce_channel_limits() from public,anon,authenticated;
create trigger channel_message_interval before insert on public.messages for each row execute function private.enforce_channel_limits();
create trigger channel_voice_capacity before insert or update of channel_id,seen_at on public.voice_members for each row execute function private.enforce_channel_limits();

create or replace function public.manage_channel_settings(p_server uuid,p_scope text,p_id uuid,p_action text,p_data jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  cat boolean:=p_scope='category';
  c public.channels%rowtype;
  g public.server_categories%rowtype;
  title text:=btrim(p_data->>'name');
  dest uuid;
  result uuid:=p_id;
  permits text[]; denies text[];
  ids uuid[]; idx integer;
begin
  perform private.assert_aal2();
  if auth.uid() is null or not coalesce(public.has_server_permission(p_server,'manage_channels'),false)
    then raise exception 'missing_permission:manage_channels'; end if;
  if p_scope is null or p_scope not in ('category','channel') then raise exception 'invalid_permission_scope'; end if;
  perform pg_advisory_xact_lock(hashtextextended('settings:'||p_server::text,0));
  if cat then
    select * into g from public.server_categories where id=p_id and server_id=p_server for update;
  else
    select * into c from public.channels where id=p_id and server_id=p_server and kind in ('voice','text') for update;
  end if;
  if not found then raise exception 'invalid_permission_scope'; end if;
  if p_action='delete' then
    if (p_data->>'confirm') is distinct from coalesce(c.name,g.name) then raise exception 'channel_confirmation'; end if;
    if cat then
      if exists(select from public.channels where category_id=p_id) then raise exception 'category_not_empty'; end if;
      delete from public.server_categories where id=p_id;
    else
      if c.kind='text' and not exists(select from public.channels where server_id=p_server and kind='text' and id<>p_id)
        then raise exception 'last_text_channel'; end if;
      if exists(select from public.voice_members where channel_id=p_id and seen_at>now()-interval '45 seconds')
        then raise exception 'voice_in_use'; end if;
      delete from public.server_invites where voice_channel_id=p_id;
      delete from public.channels where id=p_id;
    end if;
    delete from public.server_permission_overrides where scope_type=p_scope and scope_id=p_id and server_id=p_server;
  elsif p_action='sync' and not cat and c.category_id is not null then
    delete from public.server_permission_overrides where server_id=p_server and scope_type='channel' and scope_id=p_id;
  elsif p_action='move' then
    dest:=(p_data->>'target')::uuid;
    if cat then
      select array_agg(id order by position,id) into ids from public.server_categories where server_id=p_server;
    else
      select array_agg(id order by position,id) into ids from public.channels where server_id=p_server and kind=c.kind
        and category_id is not distinct from c.category_id;
    end if;
    idx:=array_position(ids,dest);
    if idx is null then raise exception 'invalid_permission_scope'; end if;
    ids:=array_remove(ids,p_id);
    ids:=ids[1:idx-1]||array[p_id]||ids[idx:];
    if cat then
      update public.server_categories set position=array_position(ids,id) where id=any(ids) and position<>array_position(ids,id);
    else
      update public.channels set position=array_position(ids,id) where id=any(ids) and position<>array_position(ids,id);
    end if;
  elsif p_action='duplicate' then
    if cat then
      insert into public.server_categories(server_id,name,position,description,icon)
        values(p_server,title,(select coalesce(max(position),0)+1 from public.server_categories where server_id=p_server),g.description,g.icon) returning id into result;
    else
      insert into public.channels(server_id,name,kind,category_id,position,description,icon,slow_seconds,voice_limit)
        values(p_server,title,c.kind,c.category_id,(select coalesce(max(position),0)+1 from public.channels where server_id=p_server),
          c.description,c.icon,c.slow_seconds,c.voice_limit) returning id into result;
    end if;
    insert into public.server_permission_overrides(server_id,scope_type,scope_id,target_type,target_id,allow_permissions,deny_permissions,created_by)
      select p_server,p_scope,result,target_type,target_id,allow_permissions,deny_permissions,auth.uid()
      from public.server_permission_overrides where server_id=p_server and scope_type=p_scope and scope_id=p_id;
  elsif p_action='save' then
    if cat then
      update public.server_categories set name=title,description=coalesce(p_data->>'description',''),icon=coalesce(p_data->>'icon','') where id=p_id;
    else
      dest:=nullif(p_data->>'category','')::uuid;
      if dest is not null and not exists(select from public.server_categories where id=dest and server_id=p_server)
        then raise exception 'invalid_permission_scope'; end if;
      update public.channels set name=title,description=coalesce(p_data->>'description',''),icon=coalesce(p_data->>'icon',''),
        category_id=dest,slow_seconds=case when kind='text' then coalesce((p_data->>'slow')::int,0) else 0 end,
        voice_limit=case when kind='voice' then coalesce((p_data->>'capacity')::int,10) else 10 end where id=p_id;
    end if;
    if p_data ? 'restricted' then
      select allow_permissions,deny_permissions into permits,denies from public.server_permission_overrides
        where server_id=p_server and scope_type=p_scope and scope_id=p_id and target_type='everyone';
      permits:=array_remove(coalesce(permits,'{}'),'view_channel');
      denies:=array_remove(coalesce(denies,'{}'),'view_channel');
      if (p_data->>'restricted')::boolean then denies:=array_append(denies,'view_channel'); end if;
      perform public.set_channel_permission_override(p_server,p_scope,p_id,'everyone',null,permits,denies);
    end if;
  else raise exception 'invalid_action'; end if;
  return result;
end $$;
revoke all on function public.manage_channel_settings(uuid,text,uuid,text,jsonb) from public,anon;
grant execute on function public.manage_channel_settings(uuid,text,uuid,text,jsonb) to authenticated;
