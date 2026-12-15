-- Document access follows the current message's channel and active DM membership.
-- No public or authenticated Storage policy is opened.
create function private.can_read_chat_document(p_message bigint,p_channel uuid,p_owner uuid)
returns boolean language sql stable security definer set search_path='' as $f$
select auth.uid() is not null and private.aal2_satisfied() and exists(
 select 1 from public.messages m join public.channels c on c.id=m.channel_id
 where m.id=p_message and m.channel_id=p_channel and m.author_id=p_owner
 and ((c.kind='text' and private.has_channel_permission(c.id,'view_channel',auth.uid()))
 or (c.kind='dm' and exists(
 select 1 from public.dm_members mine join public.dm_members peer
 on peer.channel_id=mine.channel_id and peer.user_id<>mine.user_id
 where mine.channel_id=c.id and mine.user_id=auth.uid() and mine.state='active'
 and peer.state='active' and private.dm_allowed(mine.user_id,peer.user_id))))
);
$f$;
revoke all on function private.can_read_chat_document(bigint,uuid,uuid) from public,anon,authenticated,service_role;
create function public.list_chat_documents(p_channel uuid,p_messages bigint[])
returns table(id uuid,message_id bigint,original_name text,extension text,mime_type text,byte_size integer)
language sql stable security definer set search_path='' as $f$
 select d.id,d.message_id,d.original_name,d.extension,d.mime_type,d.byte_size
 from private.chat_document_records d
 where auth.uid() is not null and cardinality(p_messages) between 1 and 100
 and array_ndims(p_messages)=1 and d.channel_id=p_channel and d.message_id=any(p_messages)
 and d.validated_at is not null and d.published_at is not null and d.cleanup_claim is null
 and private.can_read_chat_document(d.message_id,d.channel_id,d.owner_id)
 order by d.message_id,d.created_at,d.id;
$f$;
revoke all on function public.list_chat_documents(uuid,bigint[]) from public,anon,service_role;
grant execute on function public.list_chat_documents(uuid,bigint[]) to authenticated;
create function public.authorize_chat_document_download(p_document uuid)
returns jsonb language sql stable security definer set search_path='' as $f$
 select jsonb_build_object('id',d.id,'path',d.object_path,'owner',d.owner_id,'name',d.original_name,
 'mime',d.mime_type,'extension',d.extension,'size',d.byte_size,'sha256',encode(d.sha256,'hex'))
 from private.chat_document_records d
 where d.id=p_document and d.message_id is not null and d.validated_at is not null and d.published_at is not null
 and d.cleanup_claim is null and private.can_read_chat_document(d.message_id,d.channel_id,d.owner_id)
 and exists(select 1 from storage.objects o where o.bucket_id='chat-documents' and o.name=d.object_path
 and o.metadata->>'size'=d.byte_size::text and o.metadata->>'mimetype'=d.mime_type);
$f$;
revoke all on function public.authorize_chat_document_download(uuid) from public,anon,service_role;
grant execute on function public.authorize_chat_document_download(uuid) to authenticated;
notify pgrst,'reload schema';
