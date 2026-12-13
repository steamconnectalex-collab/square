create table private.automod_rules(
 id uuid primary key default gen_random_uuid(),
 server_id uuid not null references public.servers on delete cascade,
 name text not null check(length(name) between 1 and 48),
 enabled boolean not null,
 terms text[] not null,
 links text not null check(links in ('off','allow','deny')),
 domains text[] not null,
 channels uuid[] not null, roles uuid[] not null,
 skip_channels uuid[] not null, skip_roles uuid[] not null,
 revision integer not null default 1
);
create index automod_by_server on private.automod_rules(server_id);
alter table private.automod_rules enable row level security;
revoke all on private.automod_rules from public,anon,authenticated;

create function public.automod_settings(p_server uuid,p_rule jsonb default null,p_delete boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.automod_rules; op text;
begin
 perform private.assert_aal2();
 if auth.uid() is null or not coalesce(public.is_server_member(p_server) and public.has_server_permission(p_server,'manage_server'),false)
 then raise exception 'missing_permission:manage_server'; end if;
 if p_rule is not null then
  if octet_length(p_rule::text)>64000 then raise exception 'automod_invalid'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_server::text,408));
  select * into r from jsonb_populate_record(null::private.automod_rules,p_rule);
  if p_delete then
   delete from private.automod_rules where id=r.id and server_id=p_server and revision=r.revision;
   if not found then raise exception 'automod_stale'; end if;
   op:='delete';
  else
   r.name:=btrim(r.name);
   r.terms:=array(select distinct lower(trim(regexp_replace(v,'[[:space:]]+',' ','g'))) from unnest(r.terms) v where v is not null);
   r.domains:=array(select distinct lower(trim(v)) from unnest(r.domains) v where v is not null);
   if coalesce(length(r.name),0) not between 1 and 48 or r.enabled is null or r.links is null or r.links not in ('off','allow','deny')
    or cardinality(r.terms)>50 or cardinality(r.domains)>50
    or exists(select from unnest(r.terms) v where length(v) not between 1 and 80)
    or exists(select from unnest(r.domains) v where length(v)>253 or v !~ '^([a-z0-9-]+[.])+[a-z0-9-]+$')
    or (r.links='off' and cardinality(r.terms)=0) or (r.links='deny' and cardinality(r.domains)=0)
    or r.channels is null or r.roles is null or r.skip_channels is null or r.skip_roles is null
    or r.roles && r.skip_roles or r.channels && r.skip_channels
    or exists(select from unnest(r.channels||r.skip_channels) x where not exists(select from public.channels where server_id=p_server and id=x and kind='text'))
    or exists(select from unnest(r.roles||r.skip_roles) x where not exists(select from public.server_roles where server_id=p_server and id=x and not is_default))
    then raise exception 'automod_invalid'; end if;
   if r.id is null then
    if (select count(*) from private.automod_rules where server_id=p_server)>=10 then raise exception 'automod_limit'; end if;
    insert into private.automod_rules(server_id,name,enabled,terms,links,domains,channels,roles,skip_channels,skip_roles)
    values(p_server,r.name,r.enabled,r.terms,r.links,r.domains,r.channels,r.roles,r.skip_channels,r.skip_roles) returning id into r.id;
    op:='create';
   else
    update private.automod_rules a set name=r.name,enabled=r.enabled,terms=r.terms,links=r.links,domains=r.domains,
      channels=r.channels,roles=r.roles,skip_channels=r.skip_channels,skip_roles=r.skip_roles,revision=a.revision+1
    where a.id=r.id and a.server_id=p_server and a.revision=r.revision;
    if not found then raise exception 'automod_stale'; end if;
    op:='update';
   end if;
  end if;
  insert into public.server_audit_logs(server_id,actor_id,action,details)
  values(p_server,auth.uid(),'server.updated',jsonb_build_object('automod',op,'rule_id',r.id));
 end if;
 return (select coalesce(jsonb_agg(to_jsonb(a)-'server_id' order by a.name,a.id),'[]') from private.automod_rules a where server_id=p_server);
end $$;
revoke all on function public.automod_settings(uuid,jsonb,boolean) from public,anon;
grant execute on function public.automod_settings(uuid,jsonb,boolean) to authenticated;

create function private.enforce_automod() returns trigger language plpgsql security definer set search_path='' as $$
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
  if exists(select from unnest(r.terms) term where strpos(msg,term)>0) then raise exception 'automod_term'; end if;
  if r.links='off' then continue; end if;
  if hosts is null then
   hosts:=array(select rtrim(split_part(regexp_replace(m[1],'^.*@',''),':',1),'.!,;)')
    from regexp_matches(replace(msg,chr(92),'/'),'(?:https?://|(?=www[.]))([^/[:space:]?#<>,]+)','g') m);
  end if;
  foreach host in array hosts loop
   matched:=exists(select from unnest(r.domains) d where host=d or right(host,length(d)+1)='.'||d);
   if (r.links='allow' and not matched) or (r.links='deny' and matched) then raise exception 'automod_link'; end if;
  end loop;
 end loop;
 return new;
end $$;
revoke all on function private.enforce_automod() from public,anon,authenticated;
create trigger automod_message before insert or update of content,channel_id on public.messages for each row execute function private.enforce_automod();
