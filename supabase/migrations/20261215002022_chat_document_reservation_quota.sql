-- Reservation exposes metadata only, not a signed upload URL or a Storage write.
-- The validation confirmation is callable solely by the trusted server.
create function public.reserve_chat_document(p_channel uuid,p_name text,p_extension text,p_mime text,p_size integer)
returns uuid language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid(); result uuid; pending_count bigint; pending_bytes bigint; total_bytes bigint; daily_count bigint;
begin
  if u is null then raise exception using errcode='42501',message='document_auth_required'; end if;
  perform private.assert_aal2();
  if p_channel is null or not private.can_post(p_channel)
    or not exists(select 1 from public.channels c where c.id=p_channel and
       (c.kind='text' or (c.kind='dm' and exists(
        select 1 from public.dm_members mine join public.dm_members other on other.channel_id=mine.channel_id and other.user_id<>mine.user_id
        where mine.channel_id=c.id and mine.user_id=u and mine.state='active' and other.state='active'
        and private.dm_allowed(u,other.user_id))))) then
    raise exception using errcode='42501',message='document_channel_forbidden';
  end if;
  if p_name is null or p_extension is null or p_mime is null or p_size is null or p_size not between 1 and 15728640
    or char_length(p_name)>180 or p_name ~* '^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)'
    or p_name ~* '\.(exe|com|bat|cmd|msi|scr|ps1|js|jse|vbs|vbe|hta|html?|svg|jar|lnk|reg|dll|docm|xlsm|pptm)\.'
    or p_name ~ '[‪-‮⁦-⁩]' then
    raise exception using errcode='23514',message='invalid_document_metadata';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,735));
  -- Count expired but uncleaned records too: they may still occupy Storage.
  select count(*) filter(where published_at is null),coalesce(sum(byte_size) filter(where published_at is null),0),
    coalesce(sum(byte_size),0),count(*) filter(where created_at>clock_timestamp()-interval '24 hours')
    into pending_count,pending_bytes,total_bytes,daily_count
    from private.chat_document_records where owner_id=u;
  if pending_count>=20 or pending_bytes+p_size>157286400 or total_bytes+p_size>262144000 or daily_count>=100 then
    raise exception using errcode='23514',message='document_quota_exceeded';
  end if;
  insert into private.chat_document_records(owner_id,channel_id,original_name,extension,mime_type,byte_size)
    values(u,p_channel,p_name,p_extension,p_mime,p_size) returning id into result;
  return result;
end;
$f$;
revoke all on function public.reserve_chat_document(uuid,text,text,text,integer) from public,anon,service_role;
grant execute on function public.reserve_chat_document(uuid,text,text,text,integer) to authenticated;

create function public.confirm_chat_document_validation(p_owner uuid,p_document uuid,p_size integer,p_mime text,p_sha256 text)
returns boolean language plpgsql security definer set search_path='' as $f$
declare d private.chat_document_records%rowtype;
begin
  if p_owner is null or p_document is null or p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$'
      or p_size is null or p_mime is null then return false; end if;
  select * into d from private.chat_document_records where id=p_document and owner_id=p_owner for update;
  if not found or d.expires_at<=clock_timestamp() or d.published_at is not null
      or d.byte_size<>p_size or d.mime_type<>p_mime then return false; end if;
  if d.validated_at is not null then return d.sha256=decode(p_sha256,'hex'); end if;
  -- Trusted upload worker must validate bytes and create the object first, without upsert.
  if not exists(select 1 from storage.objects o where o.bucket_id='chat-documents' and o.name=d.object_path
      and o.metadata->>'size'=p_size::text and o.metadata->>'mimetype'=p_mime) then return false; end if;
  update private.chat_document_records set validated_at=clock_timestamp(),sha256=decode(p_sha256,'hex') where id=d.id;
  return true;
end;
$f$;
revoke all on function public.confirm_chat_document_validation(uuid,uuid,integer,text,text) from public,anon,authenticated;
grant execute on function public.confirm_chat_document_validation(uuid,uuid,integer,text,text) to service_role;
notify pgrst,'reload schema';
