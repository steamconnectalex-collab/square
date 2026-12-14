-- A stable client token prevents duplicate image messages after an ambiguous HTTP failure.
alter table public.messages add column attachment_send_id uuid;
alter table public.messages add constraint messages_attachment_send_id_requires_image
  check (attachment_send_id is null or attachment_path is not null);
create unique index messages_attachment_send_id_unique on public.messages(author_id, attachment_send_id)
  where attachment_send_id is not null;
grant select (attachment_send_id), insert (attachment_send_id) on public.messages to authenticated;
notify pgrst, 'reload schema';
