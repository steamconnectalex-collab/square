begin;
do $test$
begin
  if not exists(select 1 from storage.buckets where id='chat-documents' and not public and file_size_limit=15728640 and cardinality(allowed_mime_types)=6) then raise exception 'document bucket config'; end if;
  if not exists(select 1 from storage.buckets where id='attachments' and not public and file_size_limit=15728640 and allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif']::text[]) then raise exception 'image bucket changed'; end if;
  if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='storage' and c.relname='objects' and c.relrowsecurity) then raise exception 'RLS missing'; end if;
  if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='chat_documents_closed_until_validated' and permissive='RESTRICTIVE' and cmd='ALL' and roles @> array['anon','authenticated']::name[]) then raise exception 'document guard missing'; end if;
end $test$;
set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"f0000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
do $test$
begin
  begin
    insert into storage.objects(bucket_id,name) values ('chat-documents','f0000000-0000-4000-8000-000000000001/test.pdf');
    raise exception 'authenticated document insert unexpectedly allowed';
  exception when insufficient_privilege then null;
  end;
end $test$;
reset role;
set local role anon;
do $test$
begin
  begin
    insert into storage.objects(bucket_id,name) values ('chat-documents','f0000000-0000-4000-8000-000000000001/test.pdf');
    raise exception 'anonymous document insert unexpectedly allowed';
  exception when insufficient_privilege then null;
  end;
end $test$;
reset role;
select 'document storage guard: OK' as result;
rollback;