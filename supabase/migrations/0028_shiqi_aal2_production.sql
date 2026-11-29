-- Production-compatible promotion of the AAL2 guard from the parallel database.
-- The 39 internal implementations are not callable by anon/authenticated; only service_role.
-- Existing production tables/functions are retained; this migration replaces only matching RPCs.
begin;
CREATE OR REPLACE FUNCTION private.aal2_satisfied()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN session_user::text IN ('postgres', 'supabase_admin', 'service_role') THEN true
    WHEN COALESCE((SELECT auth.jwt() ->> 'role'), '') = 'service_role' THEN true
    WHEN (SELECT auth.uid()) IS NULL THEN false
    WHEN EXISTS (
      SELECT 1
      FROM auth.mfa_factors AS f
      WHERE f.user_id = (SELECT auth.uid())
        AND f.status::text = 'verified'
    ) THEN COALESCE((SELECT auth.jwt() ->> 'aal'), '') = 'aal2'
    ELSE true
  END;
$function$;
CREATE OR REPLACE FUNCTION private.assert_aal2()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT private.aal2_satisfied() THEN
    RAISE EXCEPTION 'AAL2 required for this account'
      USING ERRCODE = '42501';
  END IF;
END;
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__ban_member(p_server uuid, p_user uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ select private.remove_from_server(p_server, p_user, true) $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__block_user(p_other uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_other is null or p_other = me then raise exception 'cannot_add_self'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:block:limit:' || me::text, 0));
  if (select count(*) from public.blocks where blocker = me) >= 200 then raise exception 'too_many_requests'; end if;
  insert into public.blocks (blocker, blocked) values (me, p_other) on conflict do nothing;
  delete from public.friendships where user_a = least(me, p_other) and user_b = greatest(me, p_other);
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__change_username(p_username text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := auth.uid(); u text := lower(btrim(coalesce(p_username, '')));
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if u !~ '^[a-z0-9._]{3,20}$' then raise exception 'invalid_username'; end if;
  if exists (select 1 from public.profiles p where lower(p.username) = u and p.id <> uid) then raise exception 'username_taken'; end if;
  update public.profiles set username = u where id = uid;
  return u;
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__create_channel(p_server uuid, p_name text, p_kind text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  nm text := btrim(coalesce(p_name, ''));
  n integer;
  pos integer;
  cid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_kind not in ('text', 'voice') then raise exception 'invalid_kind'; end if;
  if char_length(nm) < 1 or char_length(nm) > 30 then raise exception 'invalid_name'; end if;
  if not exists (select 1 from public.servers s where s.id = p_server and s.owner_id = uid) then
    raise exception 'not_owner';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:channel:create:' || p_server::text, 0));
  select count(*), coalesce(max(position), -1) + 1 into n, pos
  from public.channels where server_id = p_server;
  if n >= 30 then raise exception 'too_many_channels'; end if;
  insert into public.channels (server_id, name, kind, position)
  values (p_server, nm, p_kind, pos) returning id into cid;
  return cid;
end;
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__create_event(p_server uuid, p_title text, p_description text, p_place text, p_starts timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := auth.uid(); eid uuid; t text := btrim(coalesce(p_title, ''));
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.servers s where s.id = p_server and s.owner_id = me) then raise exception 'not_owner'; end if;
  if char_length(t) < 2 or char_length(t) > 80 then raise exception 'invalid_title'; end if;
  if p_starts is null or p_starts < now() - interval '5 minutes' then raise exception 'past_date'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:event:create:' || p_server::text, 0));
  if (select count(*) from public.server_events e where e.server_id = p_server and e.starts_at > now()) >= 25 then raise exception 'too_many_events'; end if;
  insert into public.server_events (server_id, creator_id, title, description, place, starts_at)
  values (p_server, me, t, left(btrim(coalesce(p_description, '')), 500), left(btrim(coalesce(p_place, '')), 80), p_starts) returning id into eid;
  return eid;
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__create_invite(p_server uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  c text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (
    select 1 from public.server_members m where m.server_id = p_server and m.user_id = uid
  ) then raise exception 'not_member'; end if;
  c := encode(extensions.gen_random_bytes(5), 'hex');
  insert into public.server_invites (code, server_id, created_by) values (c, p_server, uid);
  return c;
end;
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__create_server(p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := (select auth.uid());
  nm text := btrim(coalesce(p_name, ''));
  sid uuid;
  n integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if char_length(nm) < 2 or char_length(nm) > 40 then raise exception 'invalid_name'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:server:create:' || uid::text, 0));
  select count(*) into n from public.servers where owner_id = uid;
  if n >= 10 then raise exception 'too_many_servers'; end if;
  insert into public.servers (name, owner_id) values (nm, uid) returning id into sid;
  insert into public.server_members (server_id, user_id, role) values (sid, uid, 'owner');
  insert into public.channels (server_id, name, kind, position)
    values (sid, 'Geral', 'text', 0), (sid, 'Sala principal', 'voice', 1);
  return sid;
end;
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__delete_event(p_event uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.server_events e using public.servers s where e.id = p_event and s.id = e.server_id and s.owner_id = auth.uid();
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__featured_servers()
 RETURNS TABLE(id uuid, name text, level integer, members integer, joined boolean, until_ts timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  win bigint := floor(extract(epoch from now()) / 172800)::bigint;  -- janela de 48 h
  total integer; pages integer; pg integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select count(*) into total from public.servers s
   where s.is_public and s.level >= 3
     and not exists (select 1 from public.server_bans b where b.server_id = s.id and b.user_id = uid);
  if total = 0 then return; end if;
  pages := greatest(1, ceil(total / 4.0)::integer);
  pg := (win % pages)::integer;
  return query
    select r.id, r.name, r.level, r.members, r.joined, to_timestamp((win + 1) * 172800.0)
    from (
      select s.id, s.name, s.level,
             (select count(*)::integer from public.server_members m where m.server_id = s.id) as members,
             exists (select 1 from public.server_members m where m.server_id = s.id and m.user_id = uid) as joined,
             row_number() over (order by md5(s.id::text)) as rn
      from public.servers s
      where s.is_public and s.level >= 3
        and not exists (select 1 from public.server_bans b where b.server_id = s.id and b.user_id = uid)
    ) r
    where r.rn > pg * 4 and r.rn <= pg * 4 + 4
    order by r.rn;
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__get_my_settings()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select p.settings from public.profiles p where p.id = auth.uid()), '{}'::jsonb);
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__is_server_member(p_server uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.server_members m
    where m.server_id = p_server and m.user_id = (select auth.uid())
  )
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__join_public_server(p_server uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.servers s where s.id = p_server and s.is_public) then
    raise exception 'invalid_invite';
  end if;
  if exists (select 1 from public.server_bans b where b.server_id = p_server and b.user_id = uid) then
    raise exception 'banned';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:membership:limit:' || uid::text, 0));
  if exists (select 1 from public.server_members m where m.server_id = p_server and m.user_id = uid) then
    return p_server;
  end if;
  select count(*) into n from public.server_members where user_id = uid;
  if n >= 20 then raise exception 'too_many_servers'; end if;
  insert into public.server_members (server_id, user_id, role)
  values (p_server, uid, 'member') on conflict do nothing;
  return p_server;
end;
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__join_server(p_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  inv public.server_invites%rowtype;
  n integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into inv from public.server_invites
  where code = lower(btrim(coalesce(p_code, ''))) for update;
  if not found or inv.expires_at < now() or inv.uses >= inv.max_uses then
    raise exception 'invalid_invite';
  end if;
  if exists (select 1 from public.server_bans b where b.server_id = inv.server_id and b.user_id = uid) then
    raise exception 'banned';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:membership:limit:' || uid::text, 0));
  if exists (select 1 from public.server_members m where m.server_id = inv.server_id and m.user_id = uid) then
    return inv.server_id;
  end if;
  select count(*) into n from public.server_members where user_id = uid;
  if n >= 20 then raise exception 'too_many_servers'; end if;
  insert into public.server_members (server_id, user_id, role)
  values (inv.server_id, uid, 'member') on conflict do nothing;
  update public.server_invites set uses = uses + 1 where code = inv.code;
  return inv.server_id;
end;
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__kick_member(p_server uuid, p_user uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ select private.remove_from_server(p_server, p_user, false) $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__list_bans(p_server uuid)
 RETURNS TABLE(user_id uuid, username text, display_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (select 1 from public.servers s where s.id = p_server and s.owner_id = (select auth.uid())) then raise exception 'not_owner'; end if;
  return query select b.user_id, p.username::text, p.display_name::text
    from public.server_bans b left join public.profiles p on p.id = b.user_id
    where b.server_id = p_server order by b.banned_at desc;
end;
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__list_public_servers()
 RETURNS TABLE(id uuid, name text, members integer, joined boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  return query
    select s.id, s.name,
           (select count(*)::integer from public.server_members m where m.server_id = s.id),
           exists (select 1 from public.server_members m where m.server_id = s.id and m.user_id = uid)
    from public.servers s
    where s.is_public and not exists (select 1 from public.server_bans b where b.server_id = s.id and b.user_id = uid)
    order by 3 desc, s.created_at asc
    limit 50;
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__my_age_group()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select case when p.birth_date is null then 'unknown'
                               when p.birth_date <= (current_date - interval '18 years')::date then 'adult'
                               else 'teen' end
                   from public.profiles p where p.id = auth.uid()), 'unknown');
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__my_plan()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((select p.plan from public.profiles p where p.id = auth.uid()), 'free');
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__open_dm(p_other uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := auth.uid(); ch uuid; cfg jsonb; v_allow boolean; v_noreq boolean; st text := 'active'; fr boolean;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_other is null or p_other = me then raise exception 'cannot_add_self'; end if;
  if exists (select 1 from public.blocks where (blocker = me and blocked = p_other) or (blocker = p_other and blocked = me)) then raise exception 'dm_closed'; end if;
  fr := exists (select 1 from public.friendships where user_a = least(me, p_other) and user_b = greatest(me, p_other) and status = 'accepted');
  if not fr then
    if not exists (select 1 from public.server_members a join public.server_members b on b.server_id = a.server_id where a.user_id = me and b.user_id = p_other) then
      raise exception 'not_friends';
    end if;
    select coalesce(settings, '{}'::jsonb) into cfg from public.profiles where id = p_other;
    select bool_or(q.ea), bool_or(q.ea and not q.er) into v_allow, v_noreq from (
      select coalesce((cfg->'dm_over'->(a.server_id::text)->>'allow')::boolean, coalesce((cfg->>'dm_allow')::boolean, true)) as ea,
             coalesce((cfg->'dm_over'->(a.server_id::text)->>'req')::boolean, coalesce((cfg->>'dm_requests')::boolean, true)) as er
      from public.server_members a join public.server_members b on b.server_id = a.server_id
      where a.user_id = me and b.user_id = p_other) q;
    if not coalesce(v_allow, false) then raise exception 'dm_closed'; end if;
    if not coalesce(v_noreq, false) then st := 'request'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtext(least(me, p_other)::text || greatest(me, p_other)::text));
  select d1.channel_id into ch from public.dm_members d1 join public.dm_members d2 on d2.channel_id = d1.channel_id
    where d1.user_id = me and d2.user_id = p_other limit 1;
  if ch is null then
    insert into public.channels (server_id, name, kind) values (null, 'dm', 'dm') returning id into ch;
    insert into public.dm_members (channel_id, user_id, state) values (ch, me, 'active'), (ch, p_other, st);
  end if;
  return ch;
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__pin_server(p_server uuid, p_pin boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not coalesce(p_pin, false) then
    delete from public.server_pins where user_id = uid and server_id = p_server;
    return;
  end if;
  if not exists (select 1 from public.server_members m where m.server_id = p_server and m.user_id = uid) then raise exception 'not_member'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:pins:limit:' || uid::text, 0));
  if exists (select 1 from public.server_pins p where p.user_id = uid and p.server_id = p_server) then return; end if;
  if (select count(*) from public.server_pins p join public.server_members m on m.server_id = p.server_id and m.user_id = p.user_id where p.user_id = uid) >= 4 then
    raise exception 'too_many_pins';
  end if;
  insert into public.server_pins (user_id, server_id) values (uid, p_server);
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__profiles_full(p_ids uuid[])
 RETURNS TABLE(id uuid, bio text, status_text text, accent text, created_at timestamp with time zone, profile_updated_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as (select (select auth.uid()) as uid)
  select p.id,
         case when q.full then p.bio else '' end,
         case when q.full then p.status_text else '' end,
         case when q.full then p.accent else '#9D8CCF' end,
         case when q.full then p.created_at else null end,
         case when q.full then p.profile_updated_at else null end
  from public.profiles p
  cross join me
  cross join lateral (
    select (p.id = me.uid) or (
      case coalesce(p.settings->>'profile_share', 'all')
        when 'friends' then fr.is_friend
        when 'small'   then fr.is_friend or sm.small
        else true
      end) as full
    from (select exists (select 1 from public.friendships f where f.status = 'accepted'
                          and f.user_a = least(me.uid, p.id) and f.user_b = greatest(me.uid, p.id)) as is_friend) fr,
         (select exists (select 1 from public.server_members a join public.server_members b on b.server_id = a.server_id
                          where a.user_id = me.uid and b.user_id = p.id
                            and (select count(*) from public.server_members x where x.server_id = a.server_id) <= 200) as small) sm
  ) q
  where p.id = any (p_ids[1:200])
    and (p.id = me.uid or (p.deactivated_at is null and private.shares_server_with(p.id)));
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__reactivate_account()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.profiles set deactivated_at = null where id = (select auth.uid()) and deactivated_at is not null;
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__remove_friend(p_other uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  delete from public.friendships where user_a = least(me, p_other) and user_b = greatest(me, p_other);
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__respond_dm_request(p_channel uuid, p_accept boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := auth.uid(); n int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_accept then
    update public.dm_members set state = 'active' where channel_id = p_channel and user_id = me and state = 'request';
  else
    delete from public.dm_members where channel_id = p_channel and user_id = me and state = 'request';
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'no_request'; end if;
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__respond_friend_request(p_other uuid, p_accept boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := auth.uid(); a uuid; b uuid; n int; nt text; ch uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  a := least(me, p_other); b := greatest(me, p_other);
  if p_accept then
    update public.friendships set status = 'accepted' where user_a = a and user_b = b and status = 'pending' and requester = p_other returning note into nt;
    get diagnostics n = row_count;
    if n > 0 and nt is not null and btrim(nt) <> '' then
      perform pg_advisory_xact_lock(hashtext(a::text || b::text));
      select d1.channel_id into ch from public.dm_members d1 join public.dm_members d2 on d2.channel_id = d1.channel_id
        where d1.user_id = me and d2.user_id = p_other limit 1;
      if ch is null then
        insert into public.channels (server_id, name, kind) values (null, 'dm', 'dm') returning id into ch;
        insert into public.dm_members (channel_id, user_id) values (ch, me), (ch, p_other);
      end if;
      insert into public.messages (channel_id, author_id, content) values (ch, p_other, nt);
    end if;
  else
    delete from public.friendships where user_a = a and user_b = b and status = 'pending' and requester = p_other;
    get diagnostics n = row_count;
  end if;
  if n = 0 then raise exception 'no_request'; end if;
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__save_my_settings(p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 6000 then raise exception 'invalid_settings'; end if;
  update public.profiles set settings = p where id = auth.uid();
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__send_friend_request(p_username text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := auth.uid(); other uuid; a uuid; b uuid; cur record; st jsonb; ok boolean;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  select id into other from public.profiles where lower(username) = lower(regexp_replace(btrim(coalesce(p_username, '')), '^@', ''));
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
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__send_friend_request(p_username text, p_note text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r text; me uuid := auth.uid(); other uuid; nt text := nullif(btrim(coalesce(p_note, '')), '');
begin
  r := public.send_friend_request(p_username);
  if r = 'pending' and nt is not null then
    select id into other from public.profiles where lower(username) = lower(regexp_replace(btrim(coalesce(p_username, '')), '^@', ''));
    update public.friendships set note = left(nt, 120)
      where user_a = least(me, other) and user_b = greatest(me, other) and requester = me and status = 'pending';
  end if;
  return r;
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__set_my_presence(p_status text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_status not in ('online','idle','dnd','invisible') then raise exception 'invalid_status'; end if;
  update public.profiles set presence = p_status where id = auth.uid();
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__set_server_public(p_server uuid, p_public boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.servers s where s.id = p_server and s.owner_id = uid) then raise exception 'not_owner'; end if;
  update public.servers set is_public = coalesce(p_public, false) where id = p_server;
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__toggle_event_interest(p_event uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := auth.uid(); n int;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.server_events e join public.server_members sm on sm.server_id = e.server_id where e.id = p_event and sm.user_id = me) then raise exception 'not_member'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:event-interest:' || p_event::text || ':' || me::text, 0));
  delete from public.event_interest where event_id = p_event and user_id = me;
  get diagnostics n = row_count;
  if n > 0 then return false; end if;
  insert into public.event_interest (event_id, user_id) values (p_event, me);
  return true;
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__toggle_reaction(p_message bigint, p_emoji text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := auth.uid(); ch uuid; n int; e text := btrim(coalesce(p_emoji, ''));
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if char_length(e) < 1 or char_length(e) > 16 then raise exception 'invalid_emoji'; end if;
  select channel_id into ch from public.messages where id = p_message;
  if ch is null or not private.can_post(ch) then raise exception 'not_member'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:reaction:message:' || p_message::text, 0));
  delete from public.message_reactions where message_id = p_message and user_id = me and emoji = e;
  get diagnostics n = row_count;
  if n > 0 then return false; end if;
  if (select count(distinct emoji) from public.message_reactions where message_id = p_message) >= 20 then raise exception 'too_many_reactions'; end if;
  insert into public.message_reactions (message_id, user_id, emoji) values (p_message, me, e);
  return true;
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__unban_member(p_server uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (select 1 from public.servers s where s.id = p_server and s.owner_id = (select auth.uid())) then raise exception 'not_owner'; end if;
  delete from public.server_bans where server_id = p_server and user_id = p_user;
end;
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__unblock_user(p_other uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated'; end if;
  delete from public.blocks where blocker = me and blocked = p_other;
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__unsubscribe_marketing()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  update public.profiles set marketing_opt_in = false where id = auth.uid();
end $function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__voice_join(p_channel uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.channels c join public.server_members m on m.server_id = c.server_id
                 where c.id = p_channel and c.kind = 'voice' and m.user_id = uid) then
    raise exception 'not_member';
  end if;
  -- Serializa entradas concorrentes do mesmo usuário e da mesma sala.
  -- A ordem (usuário -> sala) é fixa para evitar deadlocks entre chamadas.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:voice:user:' || uid::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('shiqi:voice:channel:' || p_channel::text, 0));
  delete from public.voice_members where channel_id = p_channel and seen_at < now() - interval '45 seconds';
  delete from public.voice_members where user_id = uid and channel_id <> p_channel;
  select count(*) into n from public.voice_members where channel_id = p_channel and user_id <> uid;
  if n >= 10 then raise exception 'voice_full'; end if;
  insert into public.voice_members (channel_id, user_id) values (p_channel, uid)
  on conflict (channel_id, user_id) do update set seen_at = now(), muted = false, deafened = false, video = false, screen = false;
end;
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__voice_leave()
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.voice_members where user_id = (select auth.uid());
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__voice_ping(p_channel uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.voice_members set seen_at = now() where channel_id = p_channel and user_id = (select auth.uid());
$function$;
CREATE OR REPLACE FUNCTION private.aal2_impl__voice_set_state(p_muted boolean, p_deafened boolean, p_video boolean, p_screen boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  update public.voice_members
     set muted = coalesce(p_muted, false) or coalesce(p_deafened, false),
         deafened = coalesce(p_deafened, false),
         video = coalesce(p_video, false),
         screen = coalesce(p_screen, false),
         seen_at = now()
   where user_id = uid;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'not_in_voice'; end if;
end $function$;
CREATE OR REPLACE FUNCTION public.ban_member(p_server uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__ban_member($1, $2); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.block_user(p_other uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__block_user($1); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.change_username(p_username text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__change_username($1); END$function$;
CREATE OR REPLACE FUNCTION public.create_channel(p_server uuid, p_name text, p_kind text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__create_channel($1, $2, $3); END$function$;
CREATE OR REPLACE FUNCTION public.create_event(p_server uuid, p_title text, p_description text, p_place text, p_starts timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__create_event($1, $2, $3, $4, $5); END$function$;
CREATE OR REPLACE FUNCTION public.create_invite(p_server uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__create_invite($1); END$function$;
CREATE OR REPLACE FUNCTION public.create_server(p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__create_server($1); END$function$;
CREATE OR REPLACE FUNCTION public.delete_event(p_event uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__delete_event($1); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.featured_servers()
 RETURNS TABLE(id uuid, name text, level integer, members integer, joined boolean, until_ts timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN QUERY SELECT * FROM private.aal2_impl__featured_servers(); END$function$;
CREATE OR REPLACE FUNCTION public.get_my_settings()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__get_my_settings(); END$function$;
CREATE OR REPLACE FUNCTION public.is_server_member(p_server uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__is_server_member($1); END$function$;
CREATE OR REPLACE FUNCTION public.join_public_server(p_server uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__join_public_server($1); END$function$;
CREATE OR REPLACE FUNCTION public.join_server(p_code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__join_server($1); END$function$;
CREATE OR REPLACE FUNCTION public.kick_member(p_server uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__kick_member($1, $2); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.list_bans(p_server uuid)
 RETURNS TABLE(user_id uuid, username text, display_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN QUERY SELECT * FROM private.aal2_impl__list_bans($1); END$function$;
CREATE OR REPLACE FUNCTION public.list_public_servers()
 RETURNS TABLE(id uuid, name text, members integer, joined boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN QUERY SELECT * FROM private.aal2_impl__list_public_servers(); END$function$;
CREATE OR REPLACE FUNCTION public.my_age_group()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__my_age_group(); END$function$;
CREATE OR REPLACE FUNCTION public.my_plan()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__my_plan(); END$function$;
CREATE OR REPLACE FUNCTION public.open_dm(p_other uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__open_dm($1); END$function$;
CREATE OR REPLACE FUNCTION public.pin_server(p_server uuid, p_pin boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__pin_server($1, $2); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.profiles_full(p_ids uuid[])
 RETURNS TABLE(id uuid, bio text, status_text text, accent text, created_at timestamp with time zone, profile_updated_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN QUERY SELECT * FROM private.aal2_impl__profiles_full($1); END$function$;
CREATE OR REPLACE FUNCTION public.reactivate_account()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__reactivate_account(); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.remove_friend(p_other uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__remove_friend($1); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.respond_dm_request(p_channel uuid, p_accept boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__respond_dm_request($1, $2); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.respond_friend_request(p_other uuid, p_accept boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__respond_friend_request($1, $2); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.save_my_settings(p jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__save_my_settings($1); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.send_friend_request(p_username text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__send_friend_request($1); END$function$;
CREATE OR REPLACE FUNCTION public.send_friend_request(p_username text, p_note text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__send_friend_request($1, $2); END$function$;
CREATE OR REPLACE FUNCTION public.set_my_presence(p_status text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__set_my_presence($1); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.set_server_public(p_server uuid, p_public boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__set_server_public($1, $2); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.toggle_event_interest(p_event uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__toggle_event_interest($1); END$function$;
CREATE OR REPLACE FUNCTION public.toggle_reaction(p_message bigint, p_emoji text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); RETURN private.aal2_impl__toggle_reaction($1, $2); END$function$;
CREATE OR REPLACE FUNCTION public.unban_member(p_server uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__unban_member($1, $2); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.unblock_user(p_other uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__unblock_user($1); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.unsubscribe_marketing()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__unsubscribe_marketing(); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.voice_join(p_channel uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__voice_join($1); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.voice_leave()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__voice_leave(); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.voice_ping(p_channel uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__voice_ping($1); RETURN; END$function$;
CREATE OR REPLACE FUNCTION public.voice_set_state(p_muted boolean, p_deafened boolean, p_video boolean, p_screen boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$BEGIN PERFORM private.assert_aal2(); PERFORM private.aal2_impl__voice_set_state($1, $2, $3, $4); RETURN; END$function$;
revoke all on function private.aal2_satisfied() from public, anon;
grant execute on function private.aal2_satisfied() to authenticated, service_role;
revoke all on function private.assert_aal2() from public, anon, authenticated, service_role;
revoke all on function private.aal2_impl__ban_member(p_server uuid, p_user uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__ban_member(p_server uuid, p_user uuid) to service_role;
revoke all on function private.aal2_impl__block_user(p_other uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__block_user(p_other uuid) to service_role;
revoke all on function private.aal2_impl__change_username(p_username text) from public, anon, authenticated;
grant execute on function private.aal2_impl__change_username(p_username text) to service_role;
revoke all on function private.aal2_impl__create_channel(p_server uuid, p_name text, p_kind text) from public, anon, authenticated;
grant execute on function private.aal2_impl__create_channel(p_server uuid, p_name text, p_kind text) to service_role;
revoke all on function private.aal2_impl__create_event(p_server uuid, p_title text, p_description text, p_place text, p_starts timestamp with time zone) from public, anon, authenticated;
grant execute on function private.aal2_impl__create_event(p_server uuid, p_title text, p_description text, p_place text, p_starts timestamp with time zone) to service_role;
revoke all on function private.aal2_impl__create_invite(p_server uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__create_invite(p_server uuid) to service_role;
revoke all on function private.aal2_impl__create_server(p_name text) from public, anon, authenticated;
grant execute on function private.aal2_impl__create_server(p_name text) to service_role;
revoke all on function private.aal2_impl__delete_event(p_event uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__delete_event(p_event uuid) to service_role;
revoke all on function private.aal2_impl__featured_servers() from public, anon, authenticated;
grant execute on function private.aal2_impl__featured_servers() to service_role;
revoke all on function private.aal2_impl__get_my_settings() from public, anon, authenticated;
grant execute on function private.aal2_impl__get_my_settings() to service_role;
revoke all on function private.aal2_impl__is_server_member(p_server uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__is_server_member(p_server uuid) to service_role;
revoke all on function private.aal2_impl__join_public_server(p_server uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__join_public_server(p_server uuid) to service_role;
revoke all on function private.aal2_impl__join_server(p_code text) from public, anon, authenticated;
grant execute on function private.aal2_impl__join_server(p_code text) to service_role;
revoke all on function private.aal2_impl__kick_member(p_server uuid, p_user uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__kick_member(p_server uuid, p_user uuid) to service_role;
revoke all on function private.aal2_impl__list_bans(p_server uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__list_bans(p_server uuid) to service_role;
revoke all on function private.aal2_impl__list_public_servers() from public, anon, authenticated;
grant execute on function private.aal2_impl__list_public_servers() to service_role;
revoke all on function private.aal2_impl__my_age_group() from public, anon, authenticated;
grant execute on function private.aal2_impl__my_age_group() to service_role;
revoke all on function private.aal2_impl__my_plan() from public, anon, authenticated;
grant execute on function private.aal2_impl__my_plan() to service_role;
revoke all on function private.aal2_impl__open_dm(p_other uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__open_dm(p_other uuid) to service_role;
revoke all on function private.aal2_impl__pin_server(p_server uuid, p_pin boolean) from public, anon, authenticated;
grant execute on function private.aal2_impl__pin_server(p_server uuid, p_pin boolean) to service_role;
revoke all on function private.aal2_impl__profiles_full(p_ids uuid[]) from public, anon, authenticated;
grant execute on function private.aal2_impl__profiles_full(p_ids uuid[]) to service_role;
revoke all on function private.aal2_impl__reactivate_account() from public, anon, authenticated;
grant execute on function private.aal2_impl__reactivate_account() to service_role;
revoke all on function private.aal2_impl__remove_friend(p_other uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__remove_friend(p_other uuid) to service_role;
revoke all on function private.aal2_impl__respond_dm_request(p_channel uuid, p_accept boolean) from public, anon, authenticated;
grant execute on function private.aal2_impl__respond_dm_request(p_channel uuid, p_accept boolean) to service_role;
revoke all on function private.aal2_impl__respond_friend_request(p_other uuid, p_accept boolean) from public, anon, authenticated;
grant execute on function private.aal2_impl__respond_friend_request(p_other uuid, p_accept boolean) to service_role;
revoke all on function private.aal2_impl__save_my_settings(p jsonb) from public, anon, authenticated;
grant execute on function private.aal2_impl__save_my_settings(p jsonb) to service_role;
revoke all on function private.aal2_impl__send_friend_request(p_username text) from public, anon, authenticated;
grant execute on function private.aal2_impl__send_friend_request(p_username text) to service_role;
revoke all on function private.aal2_impl__send_friend_request(p_username text, p_note text) from public, anon, authenticated;
grant execute on function private.aal2_impl__send_friend_request(p_username text, p_note text) to service_role;
revoke all on function private.aal2_impl__set_my_presence(p_status text) from public, anon, authenticated;
grant execute on function private.aal2_impl__set_my_presence(p_status text) to service_role;
revoke all on function private.aal2_impl__set_server_public(p_server uuid, p_public boolean) from public, anon, authenticated;
grant execute on function private.aal2_impl__set_server_public(p_server uuid, p_public boolean) to service_role;
revoke all on function private.aal2_impl__toggle_event_interest(p_event uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__toggle_event_interest(p_event uuid) to service_role;
revoke all on function private.aal2_impl__toggle_reaction(p_message bigint, p_emoji text) from public, anon, authenticated;
grant execute on function private.aal2_impl__toggle_reaction(p_message bigint, p_emoji text) to service_role;
revoke all on function private.aal2_impl__unban_member(p_server uuid, p_user uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__unban_member(p_server uuid, p_user uuid) to service_role;
revoke all on function private.aal2_impl__unblock_user(p_other uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__unblock_user(p_other uuid) to service_role;
revoke all on function private.aal2_impl__unsubscribe_marketing() from public, anon, authenticated;
grant execute on function private.aal2_impl__unsubscribe_marketing() to service_role;
revoke all on function private.aal2_impl__voice_join(p_channel uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__voice_join(p_channel uuid) to service_role;
revoke all on function private.aal2_impl__voice_leave() from public, anon, authenticated;
grant execute on function private.aal2_impl__voice_leave() to service_role;
revoke all on function private.aal2_impl__voice_ping(p_channel uuid) from public, anon, authenticated;
grant execute on function private.aal2_impl__voice_ping(p_channel uuid) to service_role;
revoke all on function private.aal2_impl__voice_set_state(p_muted boolean, p_deafened boolean, p_video boolean, p_screen boolean) from public, anon, authenticated;
grant execute on function private.aal2_impl__voice_set_state(p_muted boolean, p_deafened boolean, p_video boolean, p_screen boolean) to service_role;
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as signature
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.proname like 'aal2_impl__%'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.signature);
    execute format('grant execute on function %s to service_role', f.signature);
  end loop;
end
$$;
alter policy channels_select_member on public.channels
  using (public.is_server_member(server_id) or private.is_dm_member(id));
alter policy server_members_select_member on public.server_members
  using (public.is_server_member(server_id));
alter policy servers_select_member on public.servers
  using (public.is_server_member(id));
commit;
