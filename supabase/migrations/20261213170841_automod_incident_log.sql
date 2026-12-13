create table private.automod_incidents(
 id bigint generated always as identity primary key,
 server_id uuid not null references public.servers on delete cascade,
 channel_id uuid not null references public.channels on delete cascade,
 author_id uuid not null references auth.users on delete cascade,
 happened timestamptz not null default clock_timestamp(),
 edited boolean not null, evidence text not null, shortened boolean not null,
 matches jsonb not null, outcome text not null
);
alter table private.automod_incidents enable row level security;
revoke all on private.automod_incidents from public,anon,authenticated;
create index incidents_recent on private.automod_incidents(server_id,id desc);
create index incidents_expiry on private.automod_incidents(happened);
create index incidents_member on private.automod_incidents(server_id,author_id,happened);

create or replace function private.enforce_automod() returns trigger language plpgsql security definer set search_path='' as $$
declare s uuid; r private.automod_rules; msg text; assigned uuid[]; host text; matched boolean; hosts text[];
 hits jsonb:='[]'; reason text; result text:='blocked'; prev timestamptz; last_action bigint;
begin
 if coalesce(new.content,'')='' then return new; end if;
 select server_id into s from public.channels where id=new.channel_id and kind='text';
 if s is null or not exists(select from private.automod_rules where server_id=s and enabled) then return new; end if;
 assigned:=array(select role_id from public.server_member_roles where server_id=s and user_id=new.author_id);
 msg:=lower(regexp_replace(translate(new.content,chr(8203)||chr(8204)||chr(8205)||chr(65279),''),'[[:space:]]+',' ','g'));
 for r in select * from private.automod_rules where server_id=s and enabled
  and (cardinality(channels)=0 or new.channel_id=any(channels))
  and (cardinality(roles)=0 or roles && assigned)
  and not (new.channel_id=any(skip_channels)) and not (skip_roles && assigned)
 loop
  reason:=null;
  if exists(select from unnest(r.terms) term where strpos(msg,term)>0) then reason:='term'; end if;
  if r.links<>'off' then
  if hosts is null then
   hosts:=array(select rtrim(split_part(regexp_replace(m[1],'^.*@',''),':',1),'.!,;)')
    from regexp_matches(replace(msg,chr(92),'/'),'(?:https?://|(?=www[.]))([^/[:space:]?#<>,]+)','g') m);
  end if;
  foreach host in array hosts loop
   matched:=exists(select from unnest(r.domains) d where host=d or right(host,length(d)+1)='.'||d);
   if (r.links='allow' and not matched) or (r.links='deny' and matched) then reason:=case when reason is null then 'link' else 'both' end; exit; end if;
  end loop;
  end if;
  if reason is not null then
   hits:=hits||jsonb_build_array(jsonb_build_object('id',r.id,'name',r.name,'kind',reason));
  end if;
 end loop;
 if hits='[]' then return new; end if;
 if auth.uid() is distinct from new.author_id or not coalesce(private.can_post(new.channel_id),false)
  or (tg_op='UPDATE' and (old.author_id<>new.author_id or old.channel_id<>new.channel_id))
 then raise exception 'automod_block'; end if;
 perform private.assert_aal2();
 perform 1 from public.server_members where server_id=s and user_id=new.author_id for update;
 if not found then raise exception 'automod_block'; end if;
 select last_hit into prev from private.automod_strikes where server_id=s and user_id=new.author_id;
 select id into last_action from private.member_actions where server_id=s and member_id=new.author_id order by id desc limit 1;
 if private.automod_strike(s,new.author_id,new.channel_id) then
  select action into result from private.member_actions where server_id=s and member_id=new.author_id
    and id>coalesce(last_action,0) order by id desc limit 1;
  if result is null then
   select case when last_hit=prev then 'repeat' else 'counted' end into result
   from private.automod_strikes where server_id=s and user_id=new.author_id;
  end if;
 end if;
 insert into private.automod_incidents(server_id,channel_id,author_id,edited,evidence,shortened,matches,outcome)
 values(s,new.channel_id,new.author_id,tg_op='UPDATE',left(new.content,4000),length(new.content)>4000,hits,result);
 delete from private.automod_incidents where happened<now()-interval '30 days';
 return null;
end $$;

create function public.automod_history(p_server uuid,p_before bigint default null,p_search text default '',p_kind text default 'all')
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); rank_now integer; term text:=lower(left(trim(coalesce(p_search,'')),80));
begin
 perform private.assert_aal2();
 if u is null or not coalesce(public.is_server_member(p_server) and public.has_server_permission(p_server,'moderate_members'),false)
 then raise exception 'missing_permission:moderate_members'; end if;
 rank_now:=private.server_role_position(p_server,u);
 return (select coalesce(jsonb_agg(to_jsonb(q) order by q.id desc),'[]') from (
  select e.id,e.happened,e.edited,e.evidence,e.shortened,e.matches,e.outcome,
   coalesce(p.display_name,p.username,'Membro') as name,p.username,c.name as channel,
   (select count(*) from private.automod_incidents i where i.server_id=p_server and i.author_id=e.author_id
    and i.happened between e.happened-interval '24 hours' and e.happened and i.id<=e.id
    and private.can_view_channel(i.channel_id)) as attempts
  from private.automod_incidents e join public.channels c on c.id=e.channel_id and c.server_id=p_server
  left join public.profiles p on p.id=e.author_id
  where e.server_id=p_server and e.happened>=now()-interval '30 days'
   and (p_before is null or e.id<p_before)
   and private.can_view_channel(e.channel_id) and rank_now>private.server_role_position(p_server,e.author_id)
   and (p_kind='all' or (p_kind='penalty' and e.outcome in ('warn','mute'))
    or exists(select from jsonb_array_elements(e.matches) x where x->>'kind' in (p_kind,'both') and p_kind in ('term','link')))
   and (term='' or strpos(lower(concat_ws(' ',p.display_name,p.username,c.name)),term)>0
    or exists(select from jsonb_array_elements(e.matches) x where strpos(lower(x->>'name'),term)>0))
  order by e.id desc limit 21
 ) q);
end $$;
revoke all on function public.automod_history(uuid,bigint,text,text) from public,anon;
grant execute on function public.automod_history(uuid,bigint,text,text) to authenticated;
