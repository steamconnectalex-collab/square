create table private.server_rules (
  version uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id) on delete cascade,
  content text not null check(char_length(content) between 1 and 2000),
  active boolean not null default true,
  applies_from timestamptz not null default now(),
  published_at timestamptz not null default now()
);
create unique index server_rules_current on private.server_rules(server_id) where active;
create table private.rule_acceptances (
  version uuid references private.server_rules(version) on delete cascade,
  server_id uuid not null,
  user_id uuid not null,
  accepted_at timestamptz not null default now(),
  primary key(version,user_id),
  foreign key(server_id,user_id) references public.server_members(server_id,user_id) on delete cascade
);
create index rule_acceptances_member on private.rule_acceptances(server_id,user_id);
alter table private.server_rules enable row level security;
alter table private.rule_acceptances enable row level security;
revoke all on private.server_rules,private.rule_acceptances from public,anon,authenticated;

create function private.rules_pending(s uuid,u uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
   select from private.server_rules r
   join public.server_members m on m.server_id=r.server_id and m.user_id=u
   join public.servers srv on srv.id=m.server_id
   where r.server_id=s and r.active and m.joined_at>=r.applies_from and srv.owner_id<>u
     and not exists(select from private.rule_acceptances a where a.version=r.version and a.user_id=u)
 )
$$;
revoke all on function private.rules_pending(uuid,uuid) from public,anon,authenticated;

create function public.my_server_rules() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(r.server_id,jsonb_build_object(
   'version',r.version,'text',r.content,'pending',private.rules_pending(r.server_id,m.user_id)
 )),'{}'::jsonb)
 from private.server_rules r join public.server_members m on m.server_id=r.server_id
 where r.active and m.user_id=(select auth.uid())
$$;

create function public.publish_server_rules(p_server uuid,p_version uuid,p_text text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  prev private.server_rules;
  body text:=btrim(p_text);
  v uuid;
begin
  perform private.assert_aal2();
  if auth.uid() is null or public.has_server_permission(p_server,'manage_server') is not true
    or private.rules_pending(p_server,auth.uid()) then raise exception 'missing_permission:manage_server'; end if;
  perform 1 from public.servers where id=p_server for update;
  select * into prev from private.server_rules where server_id=p_server and active;
  if prev.version is distinct from p_version then raise exception 'rules_changed'; end if;
  if body is null or char_length(body)>2000 then raise exception 'invalid_description'; end if;
  if body is not distinct from coalesce(prev.content,'') then return public.my_server_rules()->p_server::text; end if;
  update private.server_rules set active=false where version=prev.version;
  if body<>'' then
    insert into private.server_rules(server_id,content,applies_from)
      values(p_server,body,coalesce(prev.applies_from,now())) returning version into v;
  end if;
  insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
    values(p_server,auth.uid(),'server.updated',p_server,'Regras',
      jsonb_build_object('rules',case when v is null then 'off' else 'publish' end,'version',coalesce(v,prev.version)));
  return public.my_server_rules()->p_server::text;
end;
$$;

create function public.accept_server_rules(p_server uuid,p_version uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
begin
  perform private.assert_aal2();
  if uid is null or not exists(select from public.server_members where server_id=p_server and user_id=uid)
    then raise exception 'not_member'; end if;
  perform 1 from private.server_rules where server_id=p_server and version=p_version and active for share;
  if not found then raise exception 'rules_changed'; end if;
  if private.rules_pending(p_server,uid) then
    insert into private.rule_acceptances(version,server_id,user_id) values(p_version,p_server,uid)
      on conflict do nothing;
    if found then
      insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
      values(p_server,uid,'server.updated',uid,'Regras',jsonb_build_object('rules','accept','version',p_version));
    end if;
  end if;
  return public.my_server_rules()->p_server::text;
end;
$$;
revoke all on function public.accept_server_rules(uuid,uuid),public.publish_server_rules(uuid,uuid,text),public.my_server_rules() from public,anon;
grant execute on function public.accept_server_rules(uuid,uuid),public.publish_server_rules(uuid,uuid,text),public.my_server_rules() to authenticated;

create or replace function private.has_channel_permission(
  p_channel uuid,
  p_permission text,
  p_user uuid
) returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_server uuid;
  v_kind text;
  v_category uuid;
  v_allowed boolean := false;
begin
  if p_user is null or p_permission not in ('view_channel','send_messages','connect','speak') then
    return false;
  end if;

  select c.server_id, c.kind, c.category_id
    into v_server, v_kind, v_category
  from public.channels c where c.id = p_channel;
  if not found or v_server is null then return false; end if;

  if exists (select 1 from public.servers s where s.id = v_server and s.owner_id = p_user) then
    return true;
  end if;
  if not exists (
    select 1 from public.server_members m
    where m.server_id = v_server and m.user_id = p_user
  ) then return false; end if;

  if p_permission <> 'view_channel' and private.rules_pending(v_server,p_user) then return false; end if;
  if p_permission in ('send_messages','speak') and private.muted_until(v_server,p_user)>now() then return false; end if;
  if public.has_server_permission(v_server, 'administrator') then return true; end if;
  if p_permission = 'view_channel' and public.has_server_permission(v_server, 'manage_channels') then
    return true;
  end if;

  v_allowed := case p_permission
    when 'view_channel' then true
    when 'send_messages' then v_kind = 'text'
    when 'connect' then v_kind = 'voice'
    when 'speak' then v_kind = 'voice'
    else false
  end;

  if v_category is not null then
    v_allowed := private.apply_channel_permission_scope(
      v_server, 'category', v_category, p_user, p_permission, v_allowed
    );
  end if;
  v_allowed := private.apply_channel_permission_scope(
    v_server, 'channel', p_channel, p_user, p_permission, v_allowed
  );
  return v_allowed;
end;
$fn$;
