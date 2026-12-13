create table private.server_hooks(
 id uuid primary key default gen_random_uuid(),
 server_id uuid not null references public.servers(id) on delete cascade,
 name text not null check(char_length(name) between 2 and 40),
 digest bytea not null unique, enabled boolean not null default true,
 events jsonb not null default '[]', last_at timestamptz,
 unique(server_id,name)
);
revoke all on private.server_hooks from public,anon,authenticated;

create function public.server_hooks_admin(p_server uuid,p_action text,p_id uuid default null,p_name text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 secret text;
 hook private.server_hooks%rowtype;
begin
 perform private.assert_aal2();
 if auth.uid() is null or not coalesce(public.has_server_permission(p_server,'manage_server'),false)
 then raise exception 'missing_permission:manage_server'; end if;
 if p_action='list' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'enabled',enabled,'events',events) order by name),'[]')
   from private.server_hooks where server_id=p_server);
 end if;
 perform pg_advisory_xact_lock(hashtextextended('hooks:'||p_server::text,0));
 if p_action in ('create','rotate') then
  secret:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 end if;
 if p_action='create' then
  if (select count(*) from private.server_hooks where server_id=p_server)>=10 then raise exception 'hook_limit'; end if;
  insert into private.server_hooks(server_id,name,digest) values(p_server,btrim(p_name),sha256(convert_to(secret,'UTF8'))) returning * into hook;
 elsif p_action='delete' then
  delete from private.server_hooks where id=p_id and server_id=p_server returning * into hook;
 elsif p_action in ('pause','resume','rotate') then
  update private.server_hooks set enabled=case p_action when 'pause' then false when 'resume' then true else enabled end,
   digest=coalesce(sha256(convert_to(secret,'UTF8')),digest)
   where id=p_id and server_id=p_server returning * into hook;
 else raise exception 'invalid_action'; end if;
 if hook.id is null then raise exception 'invalid_hook'; end if;
 insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
 values(p_server,auth.uid(),'server.updated',hook.id,hook.name,jsonb_build_object('hook',p_action));
 return jsonb_build_object('id',hook.id,'secret',secret);
end $$;

create function public.receive_server_hook(p_token text,p_text text)
returns boolean language plpgsql security definer set search_path='' as $$
declare h private.server_hooks%rowtype;
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' or p_text is null or btrim(p_text)='' or char_length(p_text)>1000
 then raise exception 'invalid_delivery'; end if;
 select * into h from private.server_hooks where enabled and digest=sha256(convert_to(p_token,'UTF8')) for update;
 if not found then raise exception 'invalid_delivery'; end if;
 if h.last_at>clock_timestamp()-interval '5 seconds' then raise exception 'delivery_rate_limit'; end if;
 update private.server_hooks set last_at=clock_timestamp(),events=jsonb_build_array(
   jsonb_build_object('at',clock_timestamp(),'body',replace(p_text,p_token,'[oculto]'))) || (events-9)
 where id=h.id;
 return true;
end $$;
revoke all on function public.server_hooks_admin(uuid,text,uuid,text),public.receive_server_hook(text,text) from public,anon,authenticated;
grant execute on function public.server_hooks_admin(uuid,text,uuid,text) to authenticated;
grant execute on function public.receive_server_hook(text,text) to anon,authenticated;
