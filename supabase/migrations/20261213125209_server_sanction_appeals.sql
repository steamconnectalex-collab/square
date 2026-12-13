alter table private.member_actions add column revoked_at timestamptz;
alter table public.server_bans add column sanction_id uuid not null default gen_random_uuid() unique;

create table private.appeals(
 id uuid primary key default gen_random_uuid(),
 server_id uuid not null references public.servers on delete cascade,
 claimant uuid not null references auth.users on delete cascade,
 action_id bigint unique references private.member_actions on delete cascade,
 ban_id uuid unique, imposed_at timestamptz not null,
 request text not null check(length(request) between 1 and 500),
 submitted timestamptz not null default clock_timestamp(),
 reviewer uuid, accepted boolean, response text check(length(response) between 1 and 500), reviewed timestamptz,
 check(num_nonnulls(action_id,ban_id)=1)
);
alter table private.appeals enable row level security;
revoke all on private.appeals from public,anon,authenticated;
create index appeals_queue on private.appeals(server_id,submitted);
create index appeals_user on private.appeals(claimant,submitted);
create index actions_user on private.member_actions(member_id,created_at desc);

create function public.submit_appeal(p_server uuid,p_kind text,p_key text,p_request text)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 perform private.assert_aal2();
 if u is null or coalesce(length(trim(p_request)),0) not between 1 and 500 then raise exception 'invalid_appeal'; end if;
 if p_kind='ban' then
  insert into private.appeals(server_id,claimant,ban_id,imposed_at,request)
  select server_id,u,sanction_id,banned_at,trim(p_request) from public.server_bans
  where server_id=p_server and user_id=u and sanction_id=p_key::uuid for share;
 else
  insert into private.appeals(server_id,claimant,action_id,imposed_at,request)
  select server_id,u,id,created_at,trim(p_request) from private.member_actions
  where server_id=p_server and member_id=u and id=p_key::bigint and action=p_kind
    and action in ('warn','mute') and revoked_at is null for share;
 end if;
 if not found then raise exception 'invalid_appeal'; end if;
exception when unique_violation then raise exception 'duplicate_appeal';
end $$;

create function public.list_appeals(p_server uuid,p_closed boolean,p_offset integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 perform private.assert_aal2();
 if u is null then raise exception 'not_authenticated'; end if;
 if p_server is null then
  return (select coalesce(jsonb_agg(to_jsonb(q) order by q.issued desc,q.key),'[]') from (
   select x.*,s.name as server from (
    select a.server_id,a.id::text as key,a.action as kind,a.created_at as issued,a.reason,a.revoked_at is not null as revoked,
      r.request,r.accepted,r.response,r.reviewed
    from private.member_actions a left join private.appeals r on r.action_id=a.id
    where a.member_id=u and a.action in ('warn','mute')
    union all
    select coalesce(b.server_id,r.server_id),coalesce(b.sanction_id,r.ban_id)::text,'ban',coalesce(b.banned_at,r.imposed_at),
      null,b.sanction_id is null,r.request,r.accepted,r.response,r.reviewed
    from public.server_bans b full join (select * from private.appeals where claimant=u and ban_id is not null) r on r.ban_id=b.sanction_id
    where b.user_id=u or r.claimant=u
   ) x join public.servers s on s.id=x.server_id
   where (x.request is not null)=p_closed
   order by issued desc,key limit 30 offset greatest(p_offset,0)
  ) q);
 end if;
 if not coalesce(public.is_server_member(p_server) and public.has_server_permission(p_server,'moderate_members'),false)
 then raise exception 'missing_permission:moderate_members'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(q) order by q.submitted desc,q.id),'[]') from (
  select r.id,r.claimant,coalesce(p.display_name,p.username,'Membro') as name,r.submitted,
   r.imposed_at as issued,coalesce(a.action,'ban') as kind,a.reason,r.request,r.accepted,r.response,r.reviewed
  from private.appeals r left join private.member_actions a on a.id=r.action_id
  left join public.profiles p on p.id=r.claimant
  where r.server_id=p_server and r.claimant<>u and (r.accepted is not null)=p_closed
   and private.server_role_position(p_server,u)>private.server_role_position(p_server,r.claimant)
   and (r.ban_id is null or public.has_server_permission(p_server,'ban_members'))
  order by r.submitted desc,r.id limit 30 offset greatest(p_offset,0)
 ) q);
end $$;

create function public.decide_appeal(p_server uuid,p_id uuid,p_accept boolean,p_response text)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r private.appeals; a private.member_actions;
begin
 perform private.assert_aal2();
 if u is null or not coalesce(public.is_server_member(p_server) and public.has_server_permission(p_server,'moderate_members'),false)
 then raise exception 'missing_permission:moderate_members'; end if;
 select * into r from private.appeals where id=p_id and server_id=p_server and accepted is null for update;
 if not found or r.claimant=u or p_accept is null or coalesce(length(trim(p_response)),0) not between 1 and 500
 then raise exception 'invalid_appeal'; end if;
 perform 1 from public.server_members where server_id=p_server and user_id=r.claimant for update;
 if not coalesce(private.server_role_position(p_server,u)>private.server_role_position(p_server,r.claimant),false)
 then raise exception 'role_hierarchy_violation'; end if;
 if r.ban_id is not null then
  if not coalesce(public.has_server_permission(p_server,'ban_members'),false) then raise exception 'missing_permission:ban_members'; end if;
  if p_accept then
   delete from public.server_bans where server_id=p_server and user_id=r.claimant and sanction_id=r.ban_id;
  end if;
 elsif p_accept then
  update private.member_actions set revoked_at=clock_timestamp() where id=r.action_id returning * into a;
  if a.action='mute' and a.expires_at>now() and not exists(
    select from private.member_actions where server_id=p_server and member_id=r.claimant and id>a.id and action<>'warn')
  then
   insert into private.member_actions(server_id,member_id,actor,action,reason)
    values(p_server,r.claimant,u,'unmute','Recurso aceito');
   insert into public.server_audit_logs(server_id,actor_id,action,target_id) values(p_server,u,'member.unmute',r.claimant);
  end if;
 end if;
 update private.appeals set accepted=p_accept,response=trim(p_response),reviewer=u,reviewed=clock_timestamp() where id=r.id;
end $$;
revoke all on function public.submit_appeal(uuid,text,text,text),public.list_appeals(uuid,boolean,integer),public.decide_appeal(uuid,uuid,boolean,text) from public,anon;
grant execute on function public.submit_appeal(uuid,text,text,text),public.list_appeals(uuid,boolean,integer),public.decide_appeal(uuid,uuid,boolean,text) to authenticated;
create or replace function public.progressive_warning(p_server uuid,p_user uuid,p_reason text,p_expected jsonb)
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
   where server_id=p_server and member_id=p_user and action='warn' and revoked_at is null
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
-- One summary per current, lower-ranked member with a history.
-- Reasons remain exclusive to the individually authorized history RPC.
create or replace function public.server_moderation_center(p_server uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  viewer_rank integer;
begin
  perform private.assert_aal2();
  if viewer is null or not coalesce(public.is_server_member(p_server), false)
    or not coalesce(public.has_server_permission(p_server,'moderate_members'), false)
  then raise exception 'missing_permission:moderate_members'; end if;
  viewer_rank := private.server_role_position(p_server,viewer);
  return (
    with stats as (
      select member_id, max(id) as latest,
        count(*) filter (where action='warn') as warnings,
        max(id) filter (where action in ('mute','unmute')) as last_timeout
      from private.member_actions
      where server_id=p_server and member_id<>viewer and revoked_at is null
      group by member_id
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', stats.member_id, 'warnings', stats.warnings,
      'action', last_event.action, 'created_at', last_event.created_at,
      'until', case when timeout.action='mute' and timeout.expires_at>now() then timeout.expires_at end
    ) order by stats.latest desc), '[]'::jsonb)
    from stats
    join public.server_members sm on sm.server_id=p_server and sm.user_id=stats.member_id
    join private.member_actions last_event on last_event.id=stats.latest
    left join private.member_actions timeout on timeout.id=stats.last_timeout
    where private.server_role_position(p_server,stats.member_id)<viewer_rank
  );
end $$;
revoke all on function public.server_moderation_center(uuid) from public, anon;
grant execute on function public.server_moderation_center(uuid) to authenticated;
create or replace function public.member_moderation_history(p_server uuid,p_user uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform private.assert_aal2();
 if auth.uid() is null or not public.is_server_member(p_server) then raise exception 'not_server_member'; end if;
 if p_user is distinct from auth.uid() then perform private.require_moderator(p_server,p_user); end if;
 return jsonb_build_object('until',private.muted_until(p_server,p_user),'items',(
 select coalesce(jsonb_agg(to_jsonb(h) order by h.id desc),'[]') from
 (select id,action,reason,created_at,expires_at,revoked_at from private.member_actions where server_id=p_server and member_id=p_user order by id desc limit 50) h));
end $$;
