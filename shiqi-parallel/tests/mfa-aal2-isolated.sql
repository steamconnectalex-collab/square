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

INSERT INTO auth.mfa_factors (user_id, status)
VALUES ('11111111-1111-4111-8111-111111111111', 'verified');

INSERT INTO public.profiles (id, name) VALUES
  ('11111111-1111-4111-8111-111111111111', 'Alice'),
  ('22222222-2222-4222-8222-222222222222', 'Bob');

INSERT INTO public.messages (user_id, body) VALUES
  ('11111111-1111-4111-8111-111111111111', 'A message'),
  ('22222222-2222-4222-8222-222222222222', 'B message');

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
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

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

REVOKE ALL ON FUNCTION public.sample_write(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sample_scalar(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sample_rows() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sample_write(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sample_scalar(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sample_rows() TO authenticated, service_role;

SET shiqi.aal2_expected_wrappers = '3';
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
    AND p.proname LIKE 'sample_%'
    AND p.prosecdef
    AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
    AND position('private.assert_aal2()' IN lower(pg_get_functiondef(p.oid))) > 0;

  IF v_count <> 3 THEN
    RAISE EXCEPTION 'Expected 3 guarded public wrappers, found %', v_count;
  END IF;

  IF has_function_privilege('anon', 'public.sample_scalar(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon unexpectedly has EXECUTE on guarded RPC';
  END IF;

  IF to_regprocedure('private.aal2_impl__sample_scalar(uuid)') IS NULL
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
    PERFORM public.sample_write('must-not-write');
    RAISE EXCEPTION 'AAL1 unexpectedly executed write RPC' USING ERRCODE = 'P0001';
  EXCEPTION WHEN SQLSTATE '42501' THEN
    NULL;
  END;

  BEGIN
    INSERT INTO public.messages (user_id, body)
    VALUES ('11111111-1111-4111-8111-111111111111', 'blocked');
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
  IF v_count <> 1 THEN RAISE EXCEPTION 'AAL2 message read failed'; END IF;

  SELECT count(*) INTO v_count FROM storage.objects;
  IF v_count <> 1 THEN RAISE EXCEPTION 'AAL2 private Storage read failed'; END IF;

  SELECT count(*) INTO v_count FROM realtime.messages;
  IF v_count <> 1 THEN RAISE EXCEPTION 'AAL2 Realtime read failed'; END IF;

  v_value := public.sample_scalar('11111111-1111-4111-8111-111111111111');
  IF v_value IS DISTINCT FROM 'Alice' THEN RAISE EXCEPTION 'AAL2 scalar RPC failed'; END IF;

  SELECT count(*) INTO v_count FROM public.sample_rows();
  IF v_count <> 1 THEN RAISE EXCEPTION 'AAL2 set-returning RPC failed'; END IF;

  PERFORM public.sample_write('aal2-write-ok');

  INSERT INTO public.messages (user_id, body)
  VALUES ('11111111-1111-4111-8111-111111111111', 'allowed');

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
DROP FUNCTION IF EXISTS public.sample_write(text);
DROP FUNCTION IF EXISTS public.sample_scalar(uuid);
DROP FUNCTION IF EXISTS public.sample_rows();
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
