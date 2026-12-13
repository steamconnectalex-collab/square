create table private.warning_rules(
 server_id uuid primary key references public.servers on delete cascade,
 days integer not null check(days in (7,30,90)),
 mute_at integer not null check(mute_at between 0 and 10),
 minutes integer not null check(minutes in (5,15,60,360,1440,10080)),
 ban_at integer not null check(ban_at between 0 and 15),
 started timestamptz not null default clock_timestamp(),
 check(ban_at=0 or ban_at>mute_at)
);
alter table private.warning_rules enable row level security;
revoke all on private.warning_rules from public,anon,authenticated;

create function public.warning_settings(p_server uuid,p_rules jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare rules private.warning_rules;
begin
 perform private.assert_aal2();
 if not exists(select from public.servers where id=p_server and owner_id=auth.uid()) then raise exception 'missing_permission:manage_server'; end if;
 if p_rules is not null then
  insert into private.warning_rules(server_id,days,mute_at,minutes,ban_at)
  values(p_server,(p_rules->>'days')::int,(p_rules->>'mute_at')::int,(p_rules->>'minutes')::int,(p_rules->>'ban_at')::int)
  on conflict(server_id) do update set days=excluded.days,mute_at=excluded.mute_at,minutes=excluded.minutes,ban_at=excluded.ban_at,started=clock_timestamp()
  where (warning_rules.days,warning_rules.mute_at,warning_rules.minutes,warning_rules.ban_at)
    is distinct from (excluded.days,excluded.mute_at,excluded.minutes,excluded.ban_at);
  if found then
   insert into public.server_audit_logs(server_id,actor_id,action,details)
   select p_server,auth.uid(),'server.updated',to_jsonb(w)-'server_id' from private.warning_rules w where server_id=p_server;
  end if;
 end if;
 select * into rules from private.warning_rules where server_id=p_server;
 return coalesce(to_jsonb(rules)-'server_id','{"days":30,"mute_at":0,"minutes":15,"ban_at":0}'::jsonb);
end $$;

-- Keep the original checks, history, voice effects and audit together.
alter function public.moderate_server_member(uuid,uuid,text,text,integer) set schema private;
revoke all on function private.moderate_server_member(uuid,uuid,text,text,integer) from public,anon,authenticated;

create function public.progressive_warning(p_server uuid,p_user uuid,p_reason text,p_expected jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare rule private.warning_rules; n integer:=0; effect text:='warn'; plan jsonb;
begin
 perform private.assert_aal2();
 perform private.require_moderator(p_server,p_user);
 perform 1 from public.server_members where server_id=p_server and user_id=p_user for update;
 if not found then raise exception 'not_server_member'; end if;
 select * into rule from private.warning_rules where server_id=p_server for share;
 if found and (rule.mute_at>0 or rule.ban_at>0) then
  select count(*)+1 into n from private.member_actions
   where server_id=p_server and member_id=p_user and action='warn'
   and created_at>=greatest(rule.started,(select joined_at from public.server_members where server_id=p_server and user_id=p_user),now()-make_interval(days=>rule.days));
  if rule.ban_at>0 and n>=rule.ban_at then
   if not coalesce(public.has_server_permission(p_server,'ban_members'),false) then raise exception 'warning_needs_ban'; end if;
   effect:='ban';
  elsif rule.mute_at>0 and n=rule.mute_at and not coalesce(private.muted_until(p_server,p_user)>now(),false) then
   effect:='mute';
  end if;
 end if;
 plan:=jsonb_build_object('effect',effect,'count',n,'minutes',rule.minutes,'days',rule.days,'started',rule.started);
 if p_expected is null then return plan; end if;
 if plan<>p_expected then raise exception 'warning_changed'; end if;
 perform private.moderate_server_member(p_server,p_user,'warn',p_reason,null);
 if effect='mute' then
  perform private.moderate_server_member(p_server,p_user,'mute','Regra do servidor · '||n||' advertências',rule.minutes);
 elsif effect='ban' then
  perform public.ban_member(p_server,p_user);

 end if;
 return plan;
end $$;

create function public.moderate_server_member(p_server uuid,p_user uuid,p_action text,p_reason text,p_minutes integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform private.assert_aal2();
 perform private.require_moderator(p_server,p_user);
 if p_action='warn' and exists(select from private.warning_rules where server_id=p_server and (mute_at>0 or ban_at>0))
 then raise exception 'warning_changed'; end if;
 perform private.moderate_server_member(p_server,p_user,p_action,p_reason,p_minutes);
end $$;
revoke all on function public.warning_settings(uuid,jsonb),public.progressive_warning(uuid,uuid,text,jsonb),public.moderate_server_member(uuid,uuid,text,text,integer) from public,anon;
grant execute on function public.warning_settings(uuid,jsonb),public.progressive_warning(uuid,uuid,text,jsonb),public.moderate_server_member(uuid,uuid,text,text,integer) to authenticated;
