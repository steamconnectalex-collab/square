-- Usernames are unique by exact spelling, including letter case.
-- The previous lower(username) index incorrectly treated case variants as duplicates.
alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check
  check (username ~ '^[A-Za-z0-9._]{3,20}$');

drop index if exists public.profiles_username_lower_key;
create unique index if not exists profiles_username_key on public.profiles (username);

create or replace function public.get_login_email_by_username(p_username text)
returns text
language sql
security definer
set search_path to ''
as $function$
  select u.email::text
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.username = p_username
  limit 1
$function$;

create or replace function private.aal2_impl__change_username(p_username text)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  uid uuid := auth.uid();
  u text := btrim(coalesce(p_username, ''));
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if u !~ '^[A-Za-z0-9._]{3,20}$' then raise exception 'invalid_username'; end if;
  if exists (select 1 from public.profiles p where p.username = u and p.id <> uid) then
    raise exception 'username_taken';
  end if;
  update public.profiles set username = u where id = uid;
  return u;
end
$function$;

create or replace function private.aal2_impl__send_friend_request(p_username text)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  me uuid := auth.uid();
  other uuid;
  a uuid;
  b uuid;
  cur record;
  st jsonb;
  ok boolean;
  target_username text := regexp_replace(btrim(coalesce(p_username, '')), '^@', '');
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select id into other from public.profiles where username = target_username;
  if other is null then raise exception 'user_not_found'; end if;
  if other = me then raise exception 'cannot_add_self'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:friend-request:limit:' || me::text, 0));
  if exists (select 1 from public.blocks where blocker = me and blocked = other) then raise exception 'you_blocked'; end if;
  if exists (select 1 from public.blocks where blocker = other and blocked = me) then raise exception 'user_not_found'; end if;
  a := least(me, other); b := greatest(me, other);
  select * into cur from public.friendships where user_a = a and user_b = b;
  if found then
    if cur.status = 'accepted' then return 'friends'; end if;
    if cur.requester = me then return 'pending'; end if;
    update public.friendships set status = 'accepted' where user_a = a and user_b = b;
    return 'accepted';
  end if;
  select coalesce(settings, '{}'::jsonb) into st from public.profiles where id = other;
  if coalesce((st->>'fr_all')::boolean, true) = false then
    ok := (coalesce((st->>'fr_fof')::boolean, true) and exists (
            select 1 from public.friendships f1 join public.friendships f2
              on f2.status = 'accepted' and f1.status = 'accepted'
             and (case when f1.user_a = me then f1.user_b else f1.user_a end) = (case when f2.user_a = other then f2.user_b else f2.user_a end)
            where me in (f1.user_a, f1.user_b) and other in (f2.user_a, f2.user_b)))
       or (coalesce((st->>'fr_server')::boolean, true) and exists (
            select 1 from public.server_members m1 join public.server_members m2 on m2.server_id = m1.server_id
            where m1.user_id = me and m2.user_id = other));
    if not ok then raise exception 'requests_closed'; end if;
  end if;
  if (select count(*) from public.friendships where requester = me and status = 'pending') >= 30 then raise exception 'too_many_requests'; end if;
  insert into public.friendships (user_a, user_b, requester) values (a, b, me);
  return 'pending';
end
$function$;

create or replace function private.aal2_impl__send_friend_request(p_username text, p_note text)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r text;
  me uuid := auth.uid();
  other uuid;
  target_username text := regexp_replace(btrim(coalesce(p_username, '')), '^@', '');
  nt text := nullif(btrim(coalesce(p_note, '')), '');
begin
  r := public.send_friend_request(p_username);
  if r = 'pending' and nt is not null then
    select id into other from public.profiles where username = target_username;
    update public.friendships set note = left(nt, 120)
      where user_a = least(me, other) and user_b = greatest(me, other) and requester = me and status = 'pending';
  end if;
  return r;
end
$function$;
