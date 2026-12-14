-- Track only new chat uploads. Existing message paths are never cleanup candidates.
create table private.chat_upload_reservations (
  path text primary key,
  owner_id uuid not null,
  expires_at timestamptz not null default now()+interval '24 hours',
  cleanup_lease_until timestamptz
);
alter table private.chat_upload_reservations enable row level security;
revoke all on private.chat_upload_reservations from public, anon, authenticated;
create index chat_upload_reservations_owner_expiry on private.chat_upload_reservations(owner_id,expires_at);
create function public.reserve_chat_upload(p_extension text) returns text
language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid(); p text;
begin
  if u is null or p_extension is null or p_extension not in ('jpg','gif') then raise exception 'invalid_upload_reservation'; end if;
  perform private.assert_aal2();
  perform pg_advisory_xact_lock(hashtextextended(u::text,725));
  if (select count(*) from private.chat_upload_reservations where owner_id=u)>=100 then raise exception 'upload_reservation_limit'; end if;
  p:=u::text||'/draft-'||gen_random_uuid()::text||'.'||p_extension;
  insert into private.chat_upload_reservations(path,owner_id) values(p,u);
  return p;
end;
$f$;
revoke all on function public.reserve_chat_upload(text) from public,anon;
grant execute on function public.reserve_chat_upload(text) to authenticated;
-- Consume reserved paths in the same transaction as publication; a cleanup claim wins or
-- publication wins, never both. A rolled back or rejected message retains its reservation.
create function private.consume_chat_upload_reservations() returns trigger
language plpgsql security definer set search_path='' as $f$
declare p text; paths text[];
begin
  select array_agg(distinct x order by x) into paths from (
    select new.attachment_path as x
    union all select value->>'path' from jsonb_array_elements(new.extra_attachments)
  ) q where x is not null and split_part(x,'/',2) like 'draft-%';
  foreach p in array coalesce(paths,array[]::text[]) loop
    delete from private.chat_upload_reservations
      where path=p and owner_id=new.author_id and expires_at>clock_timestamp() and cleanup_lease_until is null;
    if not found then raise exception using errcode='23514',message='upload_reservation_expired'; end if;
  end loop;
  return new;
end;
$f$;
revoke all on function private.consume_chat_upload_reservations() from public,anon,authenticated;
create trigger zz_consume_chat_upload_reservations before insert on public.messages
for each row execute function private.consume_chat_upload_reservations();
-- Only the service worker can claim expired reservations. No old paths are scanned.
create function public.claim_expired_chat_uploads(p_owner uuid) returns setof text
language sql security definer set search_path='' as $f$
  with candidates as (
    select r.path from private.chat_upload_reservations r
    where r.owner_id=p_owner and r.expires_at<clock_timestamp()
      and (r.cleanup_lease_until is null or r.cleanup_lease_until<clock_timestamp())
      and not exists(select 1 from public.messages m where m.attachment_path=r.path or
        (m.extra_attachments<>'[]'::jsonb and m.extra_attachments @> jsonb_build_array(jsonb_build_object('path',r.path))))
    order by r.expires_at,r.path limit 20 for update skip locked
  )
  update private.chat_upload_reservations r set cleanup_lease_until=clock_timestamp()+interval '10 minutes'
    from candidates c where r.path=c.path returning r.path;
$f$;
revoke all on function public.claim_expired_chat_uploads(uuid) from public,anon,authenticated;
grant execute on function public.claim_expired_chat_uploads(uuid) to service_role;
create function public.finish_expired_chat_upload(p_owner uuid,p_path text) returns void
language sql security definer set search_path='' as $f$
  delete from private.chat_upload_reservations where owner_id=p_owner and path=p_path
    and expires_at<clock_timestamp() and cleanup_lease_until is not null;
$f$;
revoke all on function public.finish_expired_chat_upload(uuid,text) from public,anon,authenticated;
grant execute on function public.finish_expired_chat_upload(uuid,text) to service_role;
notify pgrst,'reload schema';
