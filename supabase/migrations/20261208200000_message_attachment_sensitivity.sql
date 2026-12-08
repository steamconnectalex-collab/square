-- A sender-provided classification lets each recipient apply their own local content policy.
-- No external image-scanning service or third-party processor is involved.
alter table public.messages
  add column if not exists attachment_sensitivity text not null default 'none';

do $migration$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.messages'::regclass
      and conname = 'messages_attachment_sensitivity_valid'
  ) then
    alter table public.messages
      add constraint messages_attachment_sensitivity_valid
      check (
        attachment_sensitivity in ('none', 'sexual', 'graphic', 'sexual+graphic')
        and (attachment_sensitivity = 'none' or attachment_path is not null)
      ) not valid;
  end if;
end
$migration$;

alter table public.messages
  validate constraint messages_attachment_sensitivity_valid;

-- Enforce the adult sender rule at the database boundary too.
create schema if not exists private;

create or replace function private.guard_message_attachment_sensitivity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.attachment_sensitivity in ('sexual', 'sexual+graphic')
     and not exists (
       select 1
       from public.profiles profile
       where profile.id = new.author_id
         and profile.birth_date is not null
         and profile.birth_date <= (current_date - interval '18 years')::date
     ) then
    raise exception using
      errcode = '23514',
      message = 'age_restricted_attachment_sensitivity';
  end if;
  return new;
end;
$function$;

revoke all on function private.guard_message_attachment_sensitivity() from public, anon, authenticated;

drop trigger if exists messages_guard_attachment_sensitivity on public.messages;
create trigger messages_guard_attachment_sensitivity
before insert or update of attachment_sensitivity, attachment_path
on public.messages
for each row
execute function private.guard_message_attachment_sensitivity();
