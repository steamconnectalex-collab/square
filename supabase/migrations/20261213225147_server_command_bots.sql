create table private.server_command_bots(
 id uuid primary key default gen_random_uuid(),
 server_id uuid not null references public.servers(id) on delete cascade,
 channel_id uuid references public.channels(id) on delete set null,
 manager uuid references auth.users(id) on delete set null,
 name text not null check(char_length(name) between 2 and 32),
 command text not null check(command ~ '^![a-z0-9_]{2,24}$'),
 reply text not null check(char_length(reply) between 1 and 500),
 enabled boolean not null default false, last_at timestamptz,
 events jsonb not null default '[]', unique(channel_id,command)
);
create index command_bots_server on private.server_command_bots(server_id);
revoke all on private.server_command_bots from public,anon,authenticated;

create function public.command_bots_admin(p_server uuid,p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 b private.server_command_bots%rowtype; dest uuid;
begin
 perform private.assert_aal2();
 if auth.uid() is null or not coalesce(public.has_server_permission(p_server,'manage_server'),false)
 then raise exception 'missing_permission:manage_server'; end if;
 if p_action<>'list' then
  perform pg_advisory_xact_lock(hashtextextended('bots:'||p_server::text,0));
  if p_action<>'create' then
   select * into b from private.server_command_bots where id=(p_data->>'id')::uuid and server_id=p_server for update;
   if not found then raise exception 'invalid_bot'; end if;
  end if;
  if p_action in ('create','edit','enable') then
   dest:=case when p_action='enable' then b.channel_id else (p_data->>'channel')::uuid end;
   if not exists(select from public.channels where id=dest and server_id=p_server and kind='text'
      and private.has_channel_permission(id,'view_channel',auth.uid()) and private.has_channel_permission(id,'send_messages',auth.uid()))
    then raise exception 'invalid_permission_scope'; end if;
  end if;
  if p_action='create' then
   if (select count(*) from private.server_command_bots where server_id=p_server)>=10 then raise exception 'bot_limit'; end if;
   insert into private.server_command_bots(server_id,channel_id,manager,name,command,reply)
    values(p_server,dest,auth.uid(),btrim(p_data->>'name'),p_data->>'command',btrim(p_data->>'reply')) returning * into b;
  elsif p_action='edit' then
   update private.server_command_bots set name=btrim(p_data->>'name'),command=p_data->>'command',reply=btrim(p_data->>'reply'),
    enabled=false,events='[]',last_at=null,manager=auth.uid(),channel_id=dest where id=b.id returning * into b;
  elsif p_action in ('pause','enable') then
   update private.server_command_bots set enabled=p_action='enable',manager=auth.uid() where id=b.id;
  elsif p_action='delete' then delete from private.server_command_bots where id=b.id;
  else raise exception 'invalid_action'; end if;
  insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
   values(p_server,auth.uid(),'server.updated',b.id,b.name,jsonb_build_object('bot',p_action,'channel_id',b.channel_id));
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'command',command,'channel',channel_id,
  'reply',reply,'enabled',enabled and channel_id is not null and manager is not null) order by name),'[]')
  from private.server_command_bots where server_id=p_server);
end $$;
revoke all on function public.command_bots_admin(uuid,text,jsonb) from public,anon;
grant execute on function public.command_bots_admin(uuid,text,jsonb) to authenticated;

create function private.reply_server_command() returns trigger language plpgsql security definer set search_path='' as $$
declare b private.server_command_bots%rowtype;
begin
 select * into b from private.server_command_bots where channel_id=new.channel_id and enabled and command=lower(btrim(new.content)) for update;
 if not found or b.last_at>clock_timestamp()-interval '10 seconds' then return new; end if;
 if coalesce('manage_server'=any(private.server_user_permissions(b.server_id,b.manager))
    and private.has_channel_permission(b.channel_id,'view_channel',b.manager)
    and private.has_channel_permission(b.channel_id,'send_messages',b.manager)
    and private.has_channel_permission(b.channel_id,'view_channel',new.author_id)
    and private.has_channel_permission(b.channel_id,'send_messages',new.author_id),false) then
  update private.server_command_bots set last_at=clock_timestamp(),
   events=jsonb_build_array(jsonb_build_object('at',clock_timestamp(),'body',b.reply))||(events-9) where id=b.id;
 end if;
 return new;
end $$;
revoke all on function private.reply_server_command() from public,anon,authenticated;
create trigger server_command_response after insert on public.messages for each row
 when(new.thread_of is null and new.content ~ '^![a-zA-Z0-9_]{2,24}$') execute function private.reply_server_command();
create or replace function public.channel_chat_hooks(p_channel uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(private.has_channel_permission(p_channel,'view_channel',auth.uid()),false)
 then raise exception 'invalid_permission_scope'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',h.id,'name',h.name,'icon',h.icon,'avatar',h.avatar_png,'events',q.items) order by h.id),'[]')
 from private.server_hooks h join public.channels c on c.id=h.channel_id and c.server_id=h.server_id and c.kind='text'
 cross join lateral (select jsonb_agg(e-'route' order by e->>'at') items from jsonb_array_elements(h.events) e
 where e->>'route'=h.route_id::text and (e->>'at')::timestamptz>=h.chat_since) q
 where h.channel_id=p_channel and h.chat_since is not null and q.items is not null) ||
 (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'icon','🤖','bot',true,'events',events) order by id),'[]')
  from private.server_command_bots where channel_id=p_channel and events<>'[]');
end $$;
