insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('chat-documents','chat-documents',false,15728640,array[
'application/pdf',
'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
'application/vnd.openxmlformats-officedocument.presentationml.presentation',
'application/zip','application/x-zip-compressed'
]::text[]);
-- Fail closed: only a future server-side validated upload pipeline can use this bucket.
create policy chat_documents_closed_until_validated on storage.objects
as restrictive for all to anon, authenticated
using (bucket_id <> 'chat-documents')
with check (bucket_id <> 'chat-documents');
comment on policy chat_documents_closed_until_validated on storage.objects is
'Temporary deny-by-default guard for document sharing. Replace only after server validation and conversation-scoped authorization are implemented and tested.';
