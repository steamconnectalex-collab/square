-- Port the parallel private-attachment read model to the production schema.
-- Attachments are private and readable only by members of the message's channel/DM.
-- Keep the bucket limit aligned with the Rust core's 15 MiB validation.
begin;
create or replace function private.can_read_attachment(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select (select auth.uid()) is not null and exists (
    select 1
    from public.messages m
    join public.channels c on c.id = m.channel_id
    where m.attachment_path = p_path
      and split_part(p_path, '/', 1) = m.author_id::text
      and split_part(p_path, '/', 2) <> ''
      and (
        (
          c.kind = 'text'
          and exists (
            select 1 from public.server_members sm
            where sm.server_id = c.server_id
              and sm.user_id = (select auth.uid())
          )
        )
        or (
          c.kind = 'dm'
          and exists (
            select 1
            from public.dm_members mine
            where mine.channel_id = c.id
              and mine.user_id = (select auth.uid())
              and mine.state = 'active'
              and exists (
                select 1
                from public.dm_members other_member
                where other_member.channel_id = c.id
                  and other_member.user_id <> (select auth.uid())
                  and private.dm_allowed((select auth.uid()), other_member.user_id)
                  and (m.author_id = (select auth.uid()) or other_member.state = 'active')
              )
          )
        )
      )
  )
$function$;
revoke all on function private.can_read_attachment(text) from public, anon;
grant execute on function private.can_read_attachment(text) to authenticated;
drop policy if exists attachments_select_own on storage.objects;
drop policy if exists attachments_select_message_member on storage.objects;
create policy attachments_select_message_member
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'attachments' and private.can_read_attachment(name));
drop policy if exists shiqi_aal2_guard on storage.objects;
create policy shiqi_aal2_guard
  on storage.objects
  as restrictive
  for all
  to authenticated
  using (private.aal2_satisfied())
  with check (private.aal2_satisfied());
update storage.buckets
set public = false,
    file_size_limit = 15728640,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif']
where id = 'attachments';
commit;
