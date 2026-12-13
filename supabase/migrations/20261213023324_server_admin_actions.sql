-- Existing invite DELETE trigger records invite.revoked without logging the code.
create or replace function public.list_server_invites(p_server uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_aal2();
  if auth.uid() is null or not coalesce(public.has_server_permission(p_server,'manage_invites'),false)
    then raise exception 'missing_permission:manage_invites'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'code',i.code,'expires_at',i.expires_at,'uses',i.uses,'max_uses',i.max_uses,
    'voice_channel_id',i.voice_channel_id,'temporary',i.temporary_membership,
    'state',case when i.expires_at <= now() then 'expired'
                 when i.uses >= i.max_uses then 'exhausted' else 'active' end
  ) order by i.created_at desc),'[]'::jsonb) from public.server_invites i where i.server_id=p_server);
end $$;

create or replace function public.revoke_server_invite(p_server uuid,p_code text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_aal2();
  if auth.uid() is null or not coalesce(public.has_server_permission(p_server,'manage_invites'),false)
    then raise exception 'missing_permission:manage_invites'; end if;
  delete from public.server_invites where server_id=p_server and code=p_code;
  if not found then raise exception 'invalid_invite'; end if;
end $$;

create or replace function public.transfer_server_ownership(p_server uuid,p_member uuid,p_confirm_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  current_server public.servers%rowtype;
begin
  perform private.assert_aal2();
  select * into current_server from public.servers where id=p_server for update;
  if not found or actor is null or current_server.owner_id is distinct from actor
    then raise exception 'owner_required'; end if;
  if p_confirm_name is distinct from current_server.name then raise exception 'server_name_confirmation_mismatch'; end if;
  if p_member is null or p_member=actor then raise exception 'invalid_recipient'; end if;
  perform 1 from public.server_members where server_id=p_server and user_id=p_member
    and role='member' and not coalesce(temporary_membership,false) for update;
  if not found or exists(select 1 from public.server_bans where server_id=p_server and user_id=p_member)
    then raise exception 'invalid_recipient'; end if;
  update public.server_members set role='member' where server_id=p_server and user_id=actor and role='owner';
  if not found then raise exception 'owner_required'; end if;
  update public.server_members set role='owner' where server_id=p_server and user_id=p_member;
  update public.servers set owner_id=p_member,updated_at=now() where id=p_server;
  insert into public.server_audit_logs(server_id,actor_id,action,target_id,target_label,details)
    values(p_server,actor,'server.updated',p_member,current_server.name,
      jsonb_build_object('changed_fields',array['owner_id'],'previous_owner',actor,'new_owner',p_member));
end $$;

revoke all on function public.list_server_invites(uuid),public.revoke_server_invite(uuid,text),
  public.transfer_server_ownership(uuid,uuid,text) from public,anon;
grant execute on function public.list_server_invites(uuid),public.revoke_server_invite(uuid,text),
  public.transfer_server_ownership(uuid,uuid,text) to authenticated;
