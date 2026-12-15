-- Reserve exactly one upload attempt per document ID. The bucket remains closed to clients.
alter table private.chat_document_records add column upload_claimed_at timestamptz;
create function private.document_upload_allowed(p_channel uuid)
returns boolean language sql stable security definer set search_path='' as $f$
select auth.uid() is not null and private.aal2_satisfied() and private.can_post(p_channel)
and exists(select 1 from public.channels c where c.id=p_channel and
  (c.kind='text' or (c.kind='dm' and exists(
   select 1 from public.dm_members mine join public.dm_members peer
   on peer.channel_id=mine.channel_id and peer.user_id<>mine.user_id
   where mine.channel_id=c.id and mine.user_id=auth.uid()
   and mine.state='active' and peer.state='active'
   and private.dm_allowed(mine.user_id,peer.user_id)))));
$f$;
revoke all on function private.document_upload_allowed(uuid) from public,anon,authenticated,service_role;
create function public.begin_chat_document_upload(p_document uuid)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid(); d private.chat_document_records%rowtype;
begin
  if u is null then return null; end if;
  perform private.assert_aal2();
  select * into d from private.chat_document_records where id=p_document and owner_id=u for update;
  if not found or d.expires_at<=clock_timestamp() or d.upload_claimed_at is not null
    or d.validated_at is not null or d.published_at is not null or not private.document_upload_allowed(d.channel_id) then return null; end if;
  update private.chat_document_records set upload_claimed_at=clock_timestamp() where id=d.id;
  return jsonb_build_object('id',d.id,'path',d.object_path,'extension',d.extension,'mime',d.mime_type,'size',d.byte_size);
end;
$f$;
revoke all on function public.begin_chat_document_upload(uuid) from public,anon,service_role;
grant execute on function public.begin_chat_document_upload(uuid) to authenticated;
create function public.recheck_chat_document_upload(p_document uuid)
returns boolean language sql stable security definer set search_path='' as $f$
select auth.uid() is not null and exists(select 1 from private.chat_document_records d
  where d.id=p_document and d.owner_id=auth.uid() and d.upload_claimed_at is not null
  and d.expires_at>statement_timestamp() and d.upload_claimed_at>statement_timestamp()-interval '5 minutes'
  and d.validated_at is null and d.published_at is null and private.document_upload_allowed(d.channel_id));
$f$;
revoke all on function public.recheck_chat_document_upload(uuid) from public,anon,service_role;
grant execute on function public.recheck_chat_document_upload(uuid) to authenticated;
notify pgrst,'reload schema';
