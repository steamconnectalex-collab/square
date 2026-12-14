-- Keep existing Storage policies and add a restrictive check only for reserved names.
create function private.can_upload_reserved_chat_path(p_path text) returns boolean
language plpgsql security definer set search_path='' as $f$
begin
  if auth.uid() is null then return false; end if;
  perform 1 from private.chat_upload_reservations r
    where r.path=p_path and r.owner_id=auth.uid() and r.expires_at>clock_timestamp()
      and r.cleanup_lease_until is null for update;
  return found;
end;
$f$;
revoke all on function private.can_upload_reserved_chat_path(text) from public,anon;
grant execute on function private.can_upload_reserved_chat_path(text) to authenticated;
create policy attachments_reserved_path_guard on storage.objects as restrictive for insert to authenticated
with check (bucket_id<>'attachments' or split_part(name,'/',2) not like 'draft-%'
  or private.can_upload_reserved_chat_path(name));
