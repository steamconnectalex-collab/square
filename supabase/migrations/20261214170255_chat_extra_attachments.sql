-- Keep the legacy primary attachment and existing message RLS.
alter table public.messages add column extra_attachments jsonb not null default '[]'::jsonb;
alter table public.messages add constraint messages_extra_attachments_limit check (
  case when jsonb_typeof(extra_attachments) = 'array' then
    jsonb_array_length(extra_attachments) <= 4 and
    (jsonb_array_length(extra_attachments) = 0 or attachment_path is not null)
  else false end
);
create index messages_extra_attachments_gin on public.messages using gin (extra_attachments jsonb_path_ops) where extra_attachments <> '[]'::jsonb;
create function private.guard_extra_message_attachments() returns trigger
language plpgsql set search_path = '' as $guard$
declare item jsonb; path text; seen text[];
begin
  if jsonb_typeof(new.extra_attachments) is distinct from 'array' then
    raise exception using errcode='23514', message='invalid_attachment_list';
  end if;
  if jsonb_array_length(new.extra_attachments) > 4 then
    raise exception using errcode='23514', message='attachment_limit';
  end if;
  if jsonb_array_length(new.extra_attachments) = 0 then return new; end if;
  if new.attachment_path is null or new.attachment_path !~ ('^'||new.author_id::text||'/[a-zA-Z0-9_-]+[.](jpg|jpeg|png|webp|gif)$') then
    raise exception using errcode='23514', message='invalid_attachment_path';
  end if;
  seen := array[new.attachment_path];
  for item in select value from jsonb_array_elements(new.extra_attachments) loop
    if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'path') is distinct from 'string'
       or (item ? 'alt' and jsonb_typeof(item->'alt') is distinct from 'string')
       or (item - 'path' - 'alt') <> '{}'::jsonb then
      raise exception using errcode='23514', message='invalid_attachment_item';
    end if;
    path := item->>'path';
    if length(path)>200 or path !~ ('^'||new.author_id::text||'/[a-zA-Z0-9_-]+[.](jpg|jpeg|png|webp|gif)$')
       or path=any(seen) or length(coalesce(item->>'alt',''))>300 then
      raise exception using errcode='23514', message='invalid_attachment_item';
    end if;
    seen := array_append(seen,path);
  end loop;
  return new;
end;
$guard$;
revoke all on function private.guard_extra_message_attachments() from public, anon, authenticated;
create trigger messages_guard_extra_attachments before insert or update of extra_attachments, attachment_path, author_id on public.messages
for each row execute function private.guard_extra_message_attachments();
grant select (extra_attachments), insert (extra_attachments, attachment_sensitivity) on public.messages to authenticated;
-- The previous read function is preserved except for matching additional paths.
CREATE OR REPLACE FUNCTION private.can_read_attachment(p_path text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (select auth.uid()) is not null and exists (
    select 1
    from public.messages m
    join public.channels c on c.id = m.channel_id
    where (m.attachment_path = p_path or (m.extra_attachments <> '[]'::jsonb and m.extra_attachments @> jsonb_build_array(jsonb_build_object('path', p_path))))
      and split_part(p_path, '/', 1) = m.author_id::text
      and split_part(p_path, '/', 2) <> ''
      and (
        (
          c.kind = 'text'
          and private.has_channel_permission(c.id, 'view_channel', (select auth.uid()))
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
  );
$function$;
notify pgrst, 'reload schema';
