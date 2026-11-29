\set ON_ERROR_STOP on
\echo 'Preparing isolated PostgreSQL fixtures for MFA/AAL2 enforcement'

SELECT 'CREATE ROLE anon NOLOGIN'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
\gexec
SELECT 'CREATE ROLE authenticated NOLOGIN'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
\gexec
SELECT 'CREATE ROLE service_role NOLOGIN BYPASSRLS'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role')
\gexec
SELECT 'CREATE ROLE authenticator NOLOGIN'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator')
\gexec
GRANT anon, authenticated, service_role TO authenticator;

BEGIN;

CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE SCHEMA storage;
CREATE SCHEMA realtime;

CREATE FUNCTION auth.jwt()
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claims', true), ''),
    '{}'
  )::jsonb;
$function$;

CREATE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT NULLIF(auth.jwt() ->> 'sub', '')::uuid;
$function$;

CREATE TABLE auth.mfa_factors (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  status text NOT NULL
);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE public.messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  server_id uuid NOT NULL,
  body text NOT NULL
);

CREATE TABLE public.sample_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  value text NOT NULL
);

CREATE TABLE storage.objects (
  id uuid PRIMARY KEY,
  bucket_id text NOT NULL,
  name text NOT NULL,
  owner_id uuid NOT NULL
);

CREATE TABLE realtime.messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic text NOT NULL,
  user_id uuid NOT NULL,
  payload jsonb NOT NULL
);

-- Snapshot of the 39 public SECURITY DEFINER RPC signatures found in the
-- Supabase project on 2026-11-29. Bodies are inert stubs except
-- is_server_member, which models the existing RLS policy dependency.
DO $fixtures$
DECLARE
  r record;
  v_body text;
  v_volatility text;
  v_strict_clause text;
BEGIN
  FOR r IN
    SELECT *
    FROM (VALUES
      ('ban_member', 'p_server uuid, p_user uuid', 'void', false, true, 'v', false),
      ('block_user', 'p_other uuid', 'void', false, true, 'v', false),
      ('change_username', 'p_username text', 'text', false, false, 'v', false),
      ('create_channel', 'p_server uuid, p_name text, p_kind text', 'uuid', false, false, 'v', false),
      ('create_event', 'p_server uuid, p_title text, p_description text, p_place text, p_starts timestamp with time zone', 'uuid', false, false, 'v', false),
      ('create_invite', 'p_server uuid', 'text', false, false, 'v', false),
      ('create_server', 'p_name text', 'uuid', false, false, 'v', false),
      ('delete_event', 'p_event uuid', 'void', false, true, 'v', false),
      ('featured_servers', '', 'TABLE(id uuid, name text, level integer, members integer, joined boolean, until_ts timestamp with time zone)', true, false, 's', false),
      ('get_my_settings', '', 'jsonb', false, false, 's', false),
      ('is_server_member', 'p_server uuid', 'boolean', false, false, 's', false),
      ('join_public_server', 'p_server uuid', 'uuid', false, false, 'v', false),
      ('join_server', 'p_code text', 'uuid', false, false, 'v', false),
      ('kick_member', 'p_server uuid, p_user uuid', 'void', false, true, 'v', false),
      ('list_bans', 'p_server uuid', 'TABLE(user_id uuid, username text, display_name text)', true, false, 'v', false),
      ('list_public_servers', '', 'TABLE(id uuid, name text, members integer, joined boolean)', true, false, 'v', false),
      ('my_age_group', '', 'text', false, false, 's', false),
      ('my_plan', '', 'text', false, false, 's', false),
      ('open_dm', 'p_other uuid', 'uuid', false, false, 'v', false),
      ('pin_server', 'p_server uuid, p_pin boolean', 'void', false, true, 'v', false),
      ('profiles_full', 'p_ids uuid[]', 'TABLE(id uuid, bio text, status_text text, accent text, created_at timestamp with time zone, profile_updated_at timestamp with time zone)', true, false, 's', false),
      ('reactivate_account', '', 'void', false, true, 'v', false),
      ('remove_friend', 'p_other uuid', 'void', false, true, 'v', false),
      ('respond_dm_request', 'p_channel uuid, p_accept boolean', 'void', false, true, 'v', false),
      ('respond_friend_request', 'p_other uuid, p_accept boolean', 'void', false, true, 'v', false),
      ('save_my_settings', 'p jsonb', 'void', false, true, 'v', false),
      ('send_friend_request', 'p_username text', 'text', false, false, 'v', false),
      ('send_friend_request', 'p_username text, p_note text', 'text', false, false, 'v', false),
      ('set_my_presence', 'p_status text', 'void', false, true, 'v', false),
      ('set_server_public', 'p_server uuid, p_public boolean', 'void', false, true, 'v', false),
      ('toggle_event_interest', 'p_event uuid', 'boolean', false, false, 'v', false),
      ('toggle_reaction', 'p_message bigint, p_emoji text', 'boolean', false, false, 'v', false),
      ('unban_member', 'p_server uuid, p_user uuid', 'void', false, true, 'v', false),
      ('unblock_user', 'p_other uuid', 'void', false, true, 'v', false),
      ('unsubscribe_marketing', '', 'void', false, true, 'v', false),
      ('voice_join', 'p_channel uuid', 'void', false, true, 'v', false),
      ('voice_leave', '', 'void', false, true, 'v', false),
      ('voice_ping', 'p_channel uuid', 'void', false, true, 'v', false),
      ('voice_set_state', 'p_muted boolean, p_deafened boolean, p_video boolean, p_screen boolean', 'void', false, true, 'v', false)
    ) AS f(proname, arguments, result_type, proretset, returns_void, provolatile, proisstrict)
  LOOP
    IF r.proname = 'is_server_member' THEN
      v_body := 'BEGIN RETURN p_server = auth.uid(); END';
    ELSIF r.returns_void OR r.proretset THEN
      v_body := 'BEGIN RETURN; END';
    ELSE
      v_body := 'BEGIN RETURN NULL; END';
    END IF;

    v_volatility := CASE WHEN r.provolatile = 's' THEN 'STABLE' ELSE 'VOLATILE' END;
    v_strict_clause := CASE WHEN r.proisstrict THEN ' STRICT' ELSE '' END;

    EXECUTE format(
      'CREATE FUNCTION public.%I(%s) RETURNS %s LANGUAGE plpgsql %s%s SECURITY DEFINER SET search_path TO '''' AS %L',
      r.proname, r.arguments, r.result_type, v_volatility, v_strict_clause, v_body
    );
  END LOOP;
END;
$fixtures$;

INSERT INTO auth.mfa_factors (user_id, status)
VALUES ('11111111-1111-4111-8111-111111111111', 'verified');

INSERT INTO public.profiles (id, name) VALUES
  ('11111111-1111-4111-8111-111111111111', 'Alice'),
  ('22222222-2222-4222-8222-222222222222', 'Bob');

INSERT INTO public.messages (user_id, server_id, body) VALUES
  ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'A message'),
  ('22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', 'B message');

INSERT INTO storage.objects (id, bucket_id, name, owner_id)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'attachments', 'a.png', '11111111-1111-4111-8111-111111111111');

INSERT INTO realtime.messages (topic, user_id, payload)
VALUES ('voice:a', '11111111-1111-4111-8111-111111111111', '{"event":"join"}');

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_owner ON public.profiles
  AS PERMISSIVE FOR ALL TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY messages_owner ON public.messages
  AS PERMISSIVE FOR ALL TO authenticated
  USING (public.is_server_member(server_id))
  WITH CHECK (public.is_server_member(server_id));

CREATE POLICY storage_owner ON storage.objects
  AS PERMISSIVE FOR ALL TO authenticated
  USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY realtime_owner ON realtime.messages
  AS PERMISSIVE FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

GRANT USAGE ON SCHEMA auth, public, storage, realtime TO authenticated, service_role;
GRANT SELECT ON public.profiles, public.messages, storage.objects, realtime.messages, public.sample_log TO authenticated, service_role;
GRANT INSERT ON public.messages, storage.objects, realtime.messages TO authenticated;

CREATE FUNCTION public.sample_write(p_value text)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  INSERT INTO public.sample_log (value) VALUES (p_value);
END;
$function$;

CREATE FUNCTION public.sample_scalar(p_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT p.name
  FROM public.profiles AS p
  WHERE p.id = p_id
    AND p.id = auth.uid();
$function$;

CREATE FUNCTION public.sample_rows()
RETURNS TABLE(id uuid, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT p.id, p.name
  FROM public.profiles AS p
  WHERE p.id = auth.uid();
$function$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;

SET shiqi.aal2_expected_wrappers = '42';
\i supabase/migrations/0026_mfa_aal2_enforcement.sql
COMMIT;

\echo 'Checking wrapper creation and anonymous denial'
DO $test$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM pg_proc AS p
  JOIN pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosecdef
    AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
    AND position('private.assert_aal2()' IN lower(pg_get_functiondef(p.oid))) > 0;

  IF v_count <> 42 THEN
    RAISE EXCEPTION 'Expected 42 guarded public wrappers (39 production signatures + 3 test RPCs), found %', v_count;
  END IF;

  IF has_function_privilege('anon', 'public.sample_scalar(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has EXECUTE on guarded RPC';
  END IF;

  IF to_regprocedure('private.aal2_impl__is_server_member(uuid)') IS NULL
     OR to_regprocedure('private.aal2_impl__sample_scalar(uuid)') IS NULL
     OR to_regprocedure('private.aal2_impl__sample_write(text)') IS NULL
     OR to_regprocedure('private.aal2_impl__sample_rows()') IS NULL THEN
    RAISE EXCEPTION 'Private implementation move was incomplete';
  END IF;
END;
$test$;

\echo 'AAL1 with a verified MFA factor must be denied'
SET SESSION AUTHORIZATION authenticator;
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal1"}', true);

DO $test$
DECLARE
  v_count integer;
BEGIN
  IF private.aal2_satisfied() THEN
    RAISE EXCEPTION 'AAL1 unexpectedly satisfied a verified MFA factor';
  END IF;

  SELECT count(*) INTO v_count FROM public.profiles;
  IF v_count <> 0 THEN RAISE EXCEPTION 'AAL1 read profiles'; END IF;

  SELECT count(*) INTO v_count FROM public.messages;
  IF v_count <> 0 THEN RAISE EXCEPTION 'AAL1 read messages'; END IF;

  SELECT count(*) INTO v_count FROM storage.objects;
  IF v_count <> 0 THEN RAISE EXCEPTION 'AAL1 read private Storage objects'; END IF;

  SELECT count(*) INTO v_count FROM realtime.messages;
  IF v_count <> 0 THEN RAISE EXCEPTION 'AAL1 read Realtime messages'; END IF;

  BEGIN
    PERFORM public.sample_scalar('11111111-1111-4111-8111-111111111111');
    RAISE EXCEPTION 'AAL1 unexpectedly executed scalar RPC' USING ERRCODE = 'P0001';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    NULL;
  END;

  BEGIN
    PERFORM public.is_server_member('11111111-1111-4111-8111-111111111111');
    RAISE EXCEPTION 'AAL1 unexpectedly executed the guarded membership RPC' USING ERRCODE = 'P0001';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    NULL;
  END;

  BEGIN
    PERFORM public.sample_write('must-not-write');
    RAISE EXCEPTION 'AAL1 unexpectedly executed write RPC' USING ERRCODE = 'P0001';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    NULL;
  END;

  BEGIN
    INSERT INTO public.messages (user_id, server_id, body)
    VALUES ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'blocked');
    RAISE EXCEPTION 'AAL1 unexpectedly inserted a message' USING ERRCODE = 'P0001';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    NULL;
  END;

  SELECT count(*) INTO v_count FROM public.sample_log;
  IF v_count <> 0 THEN RAISE EXCEPTION 'AAL1 write RPC changed data'; END IF;
END;
$test$;
ROLLBACK;
RESET SESSION AUTHORIZATION;

\echo 'AAL2 with a verified MFA factor must be allowed'
SET SESSION AUTHORIZATION authenticator;
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","aal":"aal2"}', true);

DO $test$
DECLARE
  v_count integer;
  v_value text;
BEGIN
  IF NOT private.aal2_satisfied() THEN
    RAISE EXCEPTION 'AAL2 unexpectedly rejected a verified MFA factor';
  END IF;

  SELECT count(*) INTO v_count FROM public.profiles;
  IF v_count <> 1 THEN RAISE EXCEPTION 'AAL2 profile read failed'; END IF;

  SELECT count(*) INTO v_count FROM public.messages;
  IF v_count <> 1 THEN RAISE EXCEPTION 'AAL2 message read failed; policy dependency on moved is_server_member OID may be broken'; END IF;

  IF NOT public.is_server_member('11111111-1111-4111-8111-111111111111') THEN
    RAISE EXCEPTION 'AAL2 membership RPC failed';
  END IF;

  SELECT count(*) INTO v_count FROM storage.objects;
  IF v_count <> 1 THEN RAISE EXCEPTION 'AAL2 private Storage read failed'; END IF;

  SELECT count(*) INTO v_count FROM realtime.messages;
  IF v_count <> 1 THEN RAISE EXCEPTION 'AAL2 Realtime read failed'; END IF;

  v_value := public.sample_scalar('11111111-1111-4111-8111-111111111111');
  IF v_value IS DISTINCT FROM 'Alice' THEN RAISE EXCEPTION 'AAL2 scalar RPC failed'; END IF;

  SELECT count(*) INTO v_count FROM public.sample_rows();
  IF v_count <> 1 THEN RAISE EXCEPTION 'AAL2 set-returning RPC failed'; END IF;

  PERFORM public.sample_write('aal2-write-ok');

  INSERT INTO public.messages (user_id, server_id, body)
  VALUES ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'allowed');

  INSERT INTO storage.objects (id, bucket_id, name, owner_id)
  VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'attachments', 'b.png',
          '11111111-1111-4111-8111-111111111111');

  INSERT INTO realtime.messages (topic, user_id, payload)
  VALUES ('voice:a', '11111111-1111-4111-8111-111111111111', '{"event":"state"}');

  SELECT count(*) INTO v_count FROM public.sample_log;
  IF v_count <> 1 THEN RAISE EXCEPTION 'AAL2 write RPC did not execute'; END IF;
END;
$test$;
ROLLBACK;
RESET SESSION AUTHORIZATION;

\echo 'AAL1 without a verified MFA factor must remain allowed'
SET SESSION AUTHORIZATION authenticator;
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","aal":"aal1"}', true);

DO $test$
DECLARE
  v_count integer;
  v_value text;
BEGIN
  IF NOT private.aal2_satisfied() THEN
    RAISE EXCEPTION 'AAL1 without MFA was unexpectedly blocked';
  END IF;

  SELECT count(*) INTO v_count FROM public.profiles;
  IF v_count <> 1 THEN RAISE EXCEPTION 'No-MFA user profile read failed'; END IF;

  SELECT count(*) INTO v_count FROM public.messages;
  IF v_count <> 1 THEN RAISE EXCEPTION 'No-MFA user message read failed'; END IF;

  IF NOT public.is_server_member('22222222-2222-4222-8222-222222222222') THEN
    RAISE EXCEPTION 'No-MFA membership RPC failed';
  END IF;

  v_value := public.sample_scalar('22222222-2222-4222-8222-222222222222');
  IF v_value IS DISTINCT FROM 'Bob' THEN RAISE EXCEPTION 'No-MFA user RPC failed'; END IF;
END;
$test$;
ROLLBACK;
RESET SESSION AUTHORIZATION;

\echo 'service_role must remain unblocked'
SET SESSION AUTHORIZATION authenticator;
BEGIN;
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);

DO $test$
DECLARE v_count integer;
BEGIN
  IF NOT private.aal2_satisfied() THEN
    RAISE EXCEPTION 'service_role was unexpectedly blocked';
  END IF;

  PERFORM public.sample_write('service-role-write-ok');
  SELECT count(*) INTO v_count FROM public.sample_log;
  IF v_count <> 1 THEN RAISE EXCEPTION 'service_role RPC failed'; END IF;
END;
$test$;
ROLLBACK;
RESET SESSION AUTHORIZATION;

\echo 'PostgreSQL administrative sessions must remain unblocked'
BEGIN;
SELECT set_config('request.jwt.claims', '{}', true);
DO $test$
DECLARE v_count integer;
BEGIN
  IF NOT private.aal2_satisfied() THEN
    RAISE EXCEPTION 'PostgreSQL administrative session was unexpectedly blocked';
  END IF;

  PERFORM public.sample_write('admin-write-ok');
  SELECT count(*) INTO v_count FROM public.sample_log;
  IF v_count <> 1 THEN RAISE EXCEPTION 'Administrative RPC failed'; END IF;
END;
$test$;
ROLLBACK;

\echo 'Cleaning up isolated fixtures'
DO $cleanup$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_proc AS p
    JOIN pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
  LOOP
    EXECUTE format('DROP FUNCTION %s', r.signature);
  END LOOP;
END;
$cleanup$;
DROP SCHEMA private CASCADE;
DROP SCHEMA auth CASCADE;
DROP SCHEMA storage CASCADE;
DROP SCHEMA realtime CASCADE;
DROP TABLE public.sample_log, public.messages, public.profiles CASCADE;
REVOKE USAGE ON SCHEMA public FROM authenticated, service_role;
DROP ROLE authenticator;
DROP ROLE service_role;
DROP ROLE authenticated;
DROP ROLE anon;

\echo 'Isolated MFA/AAL2 regression passed; test transactions rolled back and fixtures cleaned.'
