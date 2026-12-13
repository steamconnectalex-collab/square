alter table public.server_invites add column usage_id uuid not null default gen_random_uuid() unique;
create table private.invite_recent_usage(
  id uuid primary key references public.server_invites(usage_id) on delete cascade,
  times timestamptz[] not null
);
revoke all on private.invite_recent_usage from public,anon,authenticated;
create function private.record_invite_usage() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.invite_recent_usage as h(id,times) values(new.usage_id,array[clock_timestamp()])
 on conflict(id) do update set times=excluded.times || h.times[1:9];
 return new;
end $$;
revoke all on function private.record_invite_usage() from public,anon,authenticated;
create trigger record_invite_usage after update of uses on public.server_invites
 for each row when(new.uses>old.uses) execute function private.record_invite_usage();

create or replace function public.list_server_invites(p_server uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_aal2();
  if auth.uid() is null or not coalesce(public.has_server_permission(p_server,'manage_invites'),false)
    then raise exception 'missing_permission:manage_invites'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'created_by',i.created_by,'created_at',i.created_at,'recent',(select times from private.invite_recent_usage where id=i.usage_id),'code',i.code,'expires_at',i.expires_at,'uses',i.uses,'max_uses',i.max_uses,
    'voice_channel_id',i.voice_channel_id,'temporary',i.temporary_membership,
    'state',case when i.expires_at <= now() then 'expired'
                 when i.uses >= i.max_uses then 'exhausted' else 'active' end
  ) order by i.created_at desc),'[]'::jsonb) from public.server_invites i where i.server_id=p_server);
end $$;

create function public.revoke_server_invites_batch(p_server uuid,p_codes text[])
returns void language plpgsql security invoker set search_path='' as $$
declare item text;
begin
 if coalesce(cardinality(p_codes),0) not between 1 and 50 or
   cardinality(p_codes)<>(select count(distinct x) from unnest(p_codes) u(x))
   then raise exception 'invalid_invite'; end if;
 for item in select x from unnest(p_codes) u(x) order by x loop
   perform public.revoke_server_invite(p_server,item);
 end loop;
end $$;
revoke all on function public.revoke_server_invites_batch(uuid,text[]) from public,anon;
grant execute on function public.revoke_server_invites_batch(uuid,text[]) to authenticated;
