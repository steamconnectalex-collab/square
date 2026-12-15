alter table private.chat_document_records add column cleanup_claim uuid, add column cleanup_until timestamptz;
alter table private.chat_document_records add constraint chat_document_cleanup_pair check ((cleanup_claim is null)=(cleanup_until is null));
-- Atomic publication, with retry of the same complete document set returning the original message.
create function public.publish_chat_documents(p_channel uuid,p_documents uuid[],p_content text default '')
returns bigint language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid(); n integer; d private.chat_document_records%rowtype; m bigint; seen integer:=0; linked integer:=0; body text;
begin
 if u is null then raise exception using errcode='42501',message='document_auth_required';end if;
 perform private.assert_aal2();
 if not coalesce(private.document_upload_allowed(p_channel),false) then raise exception using errcode='42501',message='document_channel_forbidden';end if;
 n:=cardinality(p_documents);
 if n is null or n not between 1 and 5 or array_ndims(p_documents)<>1 or
    (select count(distinct x) from unnest(p_documents) x)<>n then
    raise exception using errcode='23514',message='invalid_document_set';
 end if;
 body:=coalesce(btrim(p_content),'');
 if char_length(body)>2000 then raise exception using errcode='23514',message='invalid_document_content';end if;
 if body='' then body:='📎 Documento';end if;
 for d in select * from private.chat_document_records where id=any(p_documents) and owner_id=u and channel_id=p_channel order by id for update loop
   seen:=seen+1;
   if d.published_at is not null then
     if d.message_id is null or (m is not null and m<>d.message_id) then raise exception using errcode='23514',message='document_already_published';end if;
     m:=d.message_id;linked:=linked+1;
   elsif d.validated_at is null or d.upload_claimed_at is null or d.expires_at<=clock_timestamp() or d.cleanup_claim is not null
       or not exists(select 1 from storage.objects o where o.bucket_id='chat-documents' and o.name=d.object_path and o.metadata->>'size'=d.byte_size::text and o.metadata->>'mimetype'=d.mime_type) then
     raise exception using errcode='23514',message='document_not_ready';
   end if;
 end loop;
 if seen<>n then raise exception using errcode='42501',message='document_set_forbidden';end if;
 if linked>0 then
   if linked=n and (select count(*) from private.chat_document_records where message_id=m)=n
     and exists(select 1 from public.messages where id=m and author_id=u and channel_id=p_channel) then return m;end if;
   raise exception using errcode='23514',message='document_already_published';
 end if;
 if not coalesce(private.document_upload_allowed(p_channel),false) then raise exception using errcode='42501',message='document_channel_forbidden';end if;
 -- Existing message triggers still execute (moderation, rate limits, slow mode).
 insert into public.messages(author_id,channel_id,content) values(u,p_channel,body) returning id into m;
 update private.chat_document_records set message_id=m where id=any(p_documents) and owner_id=u and channel_id=p_channel;
 return m;
end;
$f$;
revoke all on function public.publish_chat_documents(uuid,uuid[],text) from public,anon,service_role;
grant execute on function public.publish_chat_documents(uuid,uuid[],text) to authenticated;
-- Service-only claims. A live message can never qualify. Expiration includes a grace period
-- to avoid racing an upload that began shortly before expiration.
create function public.claim_chat_document_cleanup(p_owner uuid)
returns table(id uuid, object_path text, claim uuid) language sql security definer set search_path='' as $f$
 with candidates as (
  select d.id from private.chat_document_records d
  where d.owner_id=p_owner and d.message_id is null
    and (d.published_at is not null or d.expires_at<clock_timestamp()-interval '10 minutes')
    and (d.upload_claimed_at is null or d.upload_claimed_at<clock_timestamp()-interval '10 minutes')
    and (d.cleanup_until is null or d.cleanup_until<clock_timestamp())
  order by d.created_at,d.id limit 20 for update skip locked
 )
 update private.chat_document_records d set cleanup_claim=gen_random_uuid(),cleanup_until=clock_timestamp()+interval '10 minutes'
 from candidates c where d.id=c.id returning d.id,d.object_path,d.cleanup_claim;
$f$;
revoke all on function public.claim_chat_document_cleanup(uuid) from public,anon,authenticated;
grant execute on function public.claim_chat_document_cleanup(uuid) to service_role;
create function public.finish_chat_document_cleanup(p_owner uuid,p_document uuid,p_claim uuid)
returns boolean language plpgsql security definer set search_path='' as $f$
begin
 delete from private.chat_document_records d where d.id=p_document and d.owner_id=p_owner
 and d.cleanup_claim=p_claim and d.cleanup_until>clock_timestamp() and d.message_id is null
 and not exists(select 1 from storage.objects o where o.bucket_id='chat-documents' and o.name=d.object_path);
 return found;
end;
$f$;
revoke all on function public.finish_chat_document_cleanup(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.finish_chat_document_cleanup(uuid,uuid,uuid) to service_role;
notify pgrst,'reload schema';
