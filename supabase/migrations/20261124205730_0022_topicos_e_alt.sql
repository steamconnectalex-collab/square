grant insert (attachment_alt) on public.messages to authenticated;
alter table public.messages add column if not exists thread_of bigint references public.messages(id) on delete cascade;
create index if not exists messages_thread_idx on public.messages (thread_of) where thread_of is not null;
grant select (thread_of) on public.messages to authenticated;
grant insert (thread_of) on public.messages to authenticated;
create or replace function private.check_thread_parent() returns trigger language plpgsql security definer set search_path = '' as $$
declare pc uuid; pt bigint;
begin
  if new.thread_of is null then return new; end if;
  select channel_id, thread_of into pc, pt from public.messages where id = new.thread_of;
  if pc is null or pc <> new.channel_id or pt is not null then raise exception 'invalid_thread'; end if;
  return new;
end $$;
drop trigger if exists messages_check_thread on public.messages;
create trigger messages_check_thread before insert on public.messages for each row execute function private.check_thread_parent();
