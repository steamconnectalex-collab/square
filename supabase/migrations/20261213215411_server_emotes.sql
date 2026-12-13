create table private.server_emotes(
 id uuid primary key default gen_random_uuid(),
 server_id uuid not null references public.servers(id) on delete cascade,
 kind text not null check(kind in ('emoji','sticker')),
 name text not null check(name ~ '^[a-z0-9_]{2,24}$'),
 mime text not null check(mime in ('image/png','image/gif','image/webp')),
 content bytea not null check(octet_length(content) between 12 and 131072),
 unique(server_id,kind,name)
);
revoke all on private.server_emotes from public,anon,authenticated;
create function public.list_server_emotes(p_server uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.is_server_member(p_server),false) then raise exception 'not_server_member'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'name',name,'mime',mime,
 'data',replace(encode(content,'base64'),E'\n','')) order by name),'[]'::jsonb) from private.server_emotes where server_id=p_server);
end $$;
create function public.manage_server_emote(p_server uuid,p_action text,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 e private.server_emotes%rowtype;
 k text:=p_data->>'kind'; m text:=p_data->>'mime'; bytes bytea;
begin
 perform private.assert_aal2();
 if auth.uid() is null or not coalesce(public.has_server_permission(p_server,'manage_server'),false) then raise exception 'missing_permission:manage_server'; end if;
 perform pg_advisory_xact_lock(hashtextextended('emotes:'||p_server::text,0));
 if p_action='add' then
  if length(p_data->>'data')>174764 then raise exception 'invalid_emote'; end if;
  bytes:=decode(p_data->>'data','base64');
  if not coalesce(case m
    when 'image/png' then substring(bytes,1,8)=decode('89504e470d0a1a0a','hex')
    when 'image/gif' then substring(bytes,1,6) in (convert_to('GIF87a','UTF8'),convert_to('GIF89a','UTF8'))
    when 'image/webp' then substring(bytes,1,4)=convert_to('RIFF','UTF8') and substring(bytes,9,4)=convert_to('WEBP','UTF8')
    end,false) then raise exception 'invalid_emote'; end if;
  if (select count(*) from private.server_emotes where server_id=p_server and kind=k)>=(case when k='emoji' then 20 else 10 end)
    then raise exception 'emote_limit'; end if;
  insert into private.server_emotes(server_id,kind,name,mime,content) values(p_server,k,p_data->>'name',m,bytes) returning * into e;
 elsif p_action='delete' then
  delete from private.server_emotes where server_id=p_server and id=(p_data->>'id')::uuid returning * into e;
  if not found then raise exception 'invalid_emote'; end if;
 else raise exception 'invalid_action'; end if;
 insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
 values(p_server,auth.uid(),'server.updated',e.id,e.name,jsonb_build_object('emote',p_action,'kind',e.kind));
end $$;
revoke all on function public.list_server_emotes(uuid),public.manage_server_emote(uuid,text,jsonb) from public,anon;
grant execute on function public.list_server_emotes(uuid),public.manage_server_emote(uuid,text,jsonb) to authenticated;
