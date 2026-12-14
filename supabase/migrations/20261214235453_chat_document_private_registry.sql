-- Internal ledger only; no client API or direct Storage upload is enabled.
create table private.chat_document_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  channel_id uuid not null,
  original_name text not null,
  extension text not null,
  mime_type text not null,
  byte_size integer not null check (byte_size between 1 and 15728640),
  object_path text generated always as (owner_id::text || '/doc-' || id::text || '.' || extension) stored unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '24 hours'),
  validated_at timestamptz,
  sha256 bytea,
  message_id bigint references public.messages(id) on delete set null,
  published_at timestamptz,
  constraint chat_document_name_valid check (
    char_length(original_name) between 1 and 180
    and original_name=btrim(original_name)
    and original_name !~ '[[:cntrl:]<>:"/|?*]'
    and position(chr(92) in original_name)=0
    and left(original_name,1)<>'.'
    and lower(right(original_name,length(extension)+1))='.'||extension
  ),
  constraint chat_document_type_valid check (
    (extension='pdf' and mime_type='application/pdf') or
    (extension='docx' and mime_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document') or
    (extension='xlsx' and mime_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') or
    (extension='pptx' and mime_type='application/vnd.openxmlformats-officedocument.presentationml.presentation') or
    (extension='zip' and mime_type in ('application/zip','application/x-zip-compressed'))
  ),
  constraint chat_document_validation_pair check (
    (validated_at is null and sha256 is null) or
    (validated_at is not null and sha256 is not null and octet_length(sha256)=32)
  ),
  constraint chat_document_publication_valid check (
    (message_id is null or published_at is not null)
    and (published_at is null or validated_at is not null)
  ),
  constraint chat_document_expiry_valid check (expires_at>created_at)
);
alter table private.chat_document_records enable row level security;
revoke all on private.chat_document_records from public,anon,authenticated,service_role;
create index chat_document_owner_expiry_idx on private.chat_document_records(owner_id,expires_at);
create index chat_document_message_idx on private.chat_document_records(message_id) where message_id is not null;
-- Deliberately retain owner/channel IDs if the account or channel is deleted:
-- future cleanup must still know the exact object path. No access is inferred from these IDs.
create function private.guard_chat_document_record() returns trigger
language plpgsql set search_path='' as $f$
begin
  if tg_op='INSERT' then
    if new.validated_at is not null or new.sha256 is not null or new.message_id is not null or new.published_at is not null
       or not exists(select 1 from auth.users u where u.id=new.owner_id)
       or not exists(select 1 from public.channels c where c.id=new.channel_id and c.kind in ('text','dm')) then
      raise exception using errcode='23514',message='invalid_document_reservation';
    end if;
    return new;
  end if;
  if row(new.id,new.owner_id,new.channel_id,new.original_name,new.extension,new.mime_type,new.byte_size,new.created_at,new.expires_at)
     is distinct from row(old.id,old.owner_id,old.channel_id,old.original_name,old.extension,old.mime_type,old.byte_size,old.created_at,old.expires_at) then
    raise exception using errcode='23514',message='document_identity_immutable';
  end if;
  if old.validated_at is not null and row(new.validated_at,new.sha256) is distinct from row(old.validated_at,old.sha256) then
    raise exception using errcode='23514',message='document_validation_immutable';
  end if;
  if old.validated_at is null and new.validated_at is not null and old.expires_at<=clock_timestamp() then
    raise exception using errcode='23514',message='document_reservation_expired';
  end if;
  if old.published_at is not null then
    if new.published_at is distinct from old.published_at
       or (new.message_id is distinct from old.message_id and (new.message_id is not null or exists(select 1 from public.messages m where m.id=old.message_id))) then
      raise exception using errcode='23514',message='document_publication_immutable';
    end if;
  elsif new.message_id is not null then
    if new.validated_at is null or new.expires_at<=clock_timestamp()
       or not exists(select 1 from public.messages m where m.id=new.message_id and m.author_id=new.owner_id and m.channel_id=new.channel_id) then
      raise exception using errcode='23514',message='document_message_scope_invalid';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(new.message_id::text,734));
    if (select count(*) from private.chat_document_records d where d.message_id=new.message_id)>=5 then
      raise exception using errcode='23514',message='document_message_limit';
    end if;
    new.published_at:=clock_timestamp();
  elsif new.published_at is not null then
    raise exception using errcode='23514',message='document_message_required';
  end if;
  return new;
end;
$f$;
revoke all on function private.guard_chat_document_record() from public,anon,authenticated,service_role;
create trigger guard_chat_document_record before insert or update on private.chat_document_records
for each row execute function private.guard_chat_document_record();
