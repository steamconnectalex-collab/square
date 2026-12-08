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
