alter table private.warning_rules add column if not exists auto_every integer not null default 0 check(auto_every in (0,2,3,5,10));
create table if not exists private.automod_strikes(
 server_id uuid not null references public.servers on delete cascade,
 user_id uuid not null references auth.users on delete cascade,
 hits timestamptz[] not null, last_hit timestamptz not null,
 primary key(server_id,user_id)
);
alter table private.automod_strikes enable row level security;
revoke all on private.automod_strikes from public,anon,authenticated;
create or replace function public.warning_settings(p_server uuid,p_rules jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare rules private.warning_rules;
begin
 perform private.assert_aal2();
 if not exists(select from public.servers where id=p_server and owner_id=auth.uid()) then raise exception 'missing_permission:manage_server'; end if;
 if p_rules is not null then
  insert into private.warning_rules(server_id,days,mute_at,minutes,ban_at,auto_every)
  values(p_server,(p_rules->>'days')::int,(p_rules->>'mute_at')::int,(p_rules->>'minutes')::int,(p_rules->>'ban_at')::int,coalesce((p_rules->>'auto_every')::int,0))
  on conflict(server_id) do update set days=excluded.days,mute_at=excluded.mute_at,minutes=excluded.minutes,ban_at=excluded.ban_at,auto_every=excluded.auto_every,started=clock_timestamp()
  where (warning_rules.days,warning_rules.mute_at,warning_rules.minutes,warning_rules.ban_at,warning_rules.auto_every)
    is distinct from (excluded.days,excluded.mute_at,excluded.minutes,excluded.ban_at,excluded.auto_every);
  if found then
   insert into public.server_audit_logs(server_id,actor_id,action,details)
   select p_server,auth.uid(),'server.updated',to_jsonb(w)-'server_id' from private.warning_rules w where server_id=p_server;
  end if;
 end if;
 select * into rules from private.warning_rules where server_id=p_server;
 return coalesce(to_jsonb(rules)-'server_id','{"days":30,"mute_at":0,"minutes":15,"ban_at":0,"auto_every":0}'::jsonb);
end $$;

-- Returning true suppresses only the message, preserving the counter and notices.
create or replace function private.automod_strike(s uuid,u uuid,ch uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare cfg private.warning_rules; joined timestamptz; stamp timestamptz; prev private.automod_strikes;
 recent timestamptz[]; n integer; deadline timestamptz; why text;
begin
 if auth.uid() is distinct from u or u is null or not exists(
  select from private.warning_rules where server_id=s and auto_every>0
 ) then return false; end if;
 if not coalesce(private.can_post(ch),false)
  or public.has_server_permission(s,'manage_server') or public.has_server_permission(s,'moderate_members')
  or exists(select from public.servers where id=s and owner_id=u)
 then return false; end if;
 perform private.assert_aal2();
 select joined_at into joined from public.server_members where server_id=s and user_id=u for update;
 if not found then return false; end if;
 select * into cfg from private.warning_rules where server_id=s and auto_every>0 for share;
 if not found then return false; end if;
 stamp:=clock_timestamp();
 if private.muted_until(s,u)>stamp then return false; end if;
 select * into prev from private.automod_strikes where server_id=s and user_id=u;
 if prev.last_hit>=greatest(joined,cfg.started,stamp-interval '10 seconds') then return true; end if;
 recent:=array(select x from unnest(prev.hits) x where x>=greatest(joined,cfg.started,stamp-interval '24 hours'));
 recent:=array_append(recent,stamp);
 insert into private.automod_strikes(server_id,user_id,hits,last_hit)
 values(s,u,case when cardinality(recent)>=cfg.auto_every then '{}'::timestamptz[] else recent end,stamp)
 on conflict(server_id,user_id) do update set hits=excluded.hits,last_hit=excluded.last_hit;
 if cardinality(recent)<cfg.auto_every then return true; end if;
 why:='AutoMod · '||cfg.auto_every||' bloqueios em 24 horas';
 insert into private.member_actions(server_id,member_id,action,reason) values(s,u,'warn',why);
 insert into public.server_audit_logs(server_id,action,target_id,details)
 values(s,'member.warn',u,'{"automod":true}');
 if cfg.mute_at>0 then
  select count(*) into n from private.member_actions where server_id=s and member_id=u and action='warn'
   and revoked_at is null and created_at>=greatest(joined,cfg.started,stamp-make_interval(days=>cfg.days));
  if n=cfg.mute_at then
   deadline:=stamp+make_interval(mins=>cfg.minutes);
   insert into private.member_actions(server_id,member_id,action,reason,expires_at)
   values(s,u,'mute','AutoMod · limite de advertências atingido',deadline);
   update public.voice_members v set muted=true from public.channels c where c.id=v.channel_id and c.server_id=s and v.user_id=u;
   insert into public.server_audit_logs(server_id,action,target_id,details)
   values(s,'member.mute',u,jsonb_build_object('automod',true,'expires_at',deadline));
  end if;
 end if;
 return true;
end $$;
revoke all on function private.automod_strike(uuid,uuid,uuid) from public,anon,authenticated;
create or replace function private.enforce_automod() returns trigger language plpgsql security definer set search_path='' as $$
declare s uuid; r private.automod_rules; msg text; assigned uuid[]; host text; matched boolean; hosts text[];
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
  if exists(select from unnest(r.terms) term where strpos(msg,term)>0) then if private.automod_strike(s,new.author_id,new.channel_id) then return null; end if; raise exception 'automod_term'; end if;
  if r.links='off' then continue; end if;
  if hosts is null then
   hosts:=array(select rtrim(split_part(regexp_replace(m[1],'^.*@',''),':',1),'.!,;)')
    from regexp_matches(replace(msg,chr(92),'/'),'(?:https?://|(?=www[.]))([^/[:space:]?#<>,]+)','g') m);
  end if;
  foreach host in array hosts loop
   matched:=exists(select from unnest(r.domains) d where host=d or right(host,length(d)+1)='.'||d);
   if (r.links='allow' and not matched) or (r.links='deny' and matched) then if private.automod_strike(s,new.author_id,new.channel_id) then return null; end if; raise exception 'automod_link'; end if;
  end loop;
 end loop;
 return new;
end $$;
