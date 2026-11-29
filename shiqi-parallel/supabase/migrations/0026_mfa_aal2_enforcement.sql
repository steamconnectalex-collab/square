-- 0026_mfa_aal2_enforcement.sql
-- Staged only in shiqi-parallel. Do not apply to the remote Supabase project
-- until the isolated regression passes and the user approves the cutover.
--
-- The private schema must remain excluded from PostgREST exposed schemas.
-- Existing public RPC signatures stay stable; their SECURITY DEFINER bodies
-- are moved to private implementations and guarded public wrappers replace them.

CREATE OR REPLACE FUNCTION private.aal2_satisfied()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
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
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT private.aal2_satisfied() THEN
    RAISE EXCEPTION 'AAL2 required for this account'
      USING ERRCODE = '42501';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION private.aal2_satisfied() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.aal2_satisfied() TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.assert_aal2() FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- Snapshot the exact public SECURITY DEFINER RPCs exposed to authenticated.
-- Production preflight found 39. CI sets the expected count to 3 for its
-- representative void/scalar/set-returning fixtures.
CREATE TEMP TABLE _shiqi_aal2_targets AS
SELECT
  p.oid::regprocedure AS signature,
  p.proname,
  pg_get_function_arguments(p.oid) AS arguments,
  oidvectortypes(p.proargtypes) AS argument_types,
  pg_get_function_result(p.oid) AS result_type,
  p.proretset,
  p.prorettype,
  p.pronargs,
  p.provolatile,
  p.proisstrict,
  pg_get_userbyid(p.proowner) AS owner_name
FROM pg_proc AS p
JOIN pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.prokind = 'f'
  AND p.prosecdef
  AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
  AND position('private.assert_aal2()' IN lower(pg_get_functiondef(p.oid))) = 0;

DO $migration$
DECLARE
  r record;
  v_target_count integer;
  v_remaining integer;
  v_expected_text text;
  v_expected_count integer;
  v_impl_name text;
  v_call_args text;
  v_body text;
  v_volatility text;
  v_strict_clause text;
BEGIN
  SELECT count(*) INTO v_target_count FROM pg_temp._shiqi_aal2_targets;
  v_expected_text := current_setting('shiqi.aal2_expected_wrappers', true);

  IF v_target_count = 0 THEN
    SELECT count(*) INTO v_remaining
    FROM pg_proc AS p
    JOIN pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND p.prosecdef
      AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND position('private.assert_aal2()' IN lower(pg_get_functiondef(p.oid))) = 0;

    IF v_remaining <> 0 THEN
      RAISE EXCEPTION 'AAL2 migration found % unguarded public SECURITY DEFINER RPCs but no migration targets', v_remaining;
    END IF;
    RAISE NOTICE 'AAL2 wrappers already present; no function move required.';
  ELSE
    IF v_expected_text IS NOT NULL THEN
      v_expected_count := v_expected_text::integer;
    ELSE
      v_expected_count := 39;
    END IF;

    IF v_target_count <> v_expected_count THEN
      RAISE EXCEPTION 'AAL2 preflight expected % public SECURITY DEFINER RPCs, found %. Review new or previously wrapped functions before applying.',
        v_expected_count, v_target_count;
    END IF;

    FOR r IN
      SELECT *
      FROM pg_temp._shiqi_aal2_targets
      ORDER BY proname, argument_types
    LOOP
      v_impl_name := 'aal2_impl__' || r.proname;

      IF to_regprocedure(format('private.%I(%s)', v_impl_name, r.argument_types)) IS NOT NULL THEN
        RAISE EXCEPTION 'AAL2 implementation already exists: private.%(%)', v_impl_name, r.argument_types;
      END IF;

      -- Move the original OID, preserving dependencies from existing policies
      -- and stored function bodies, then give the implementation a private name.
      EXECUTE format('ALTER FUNCTION %s SET SCHEMA private', r.signature);
      EXECUTE format('ALTER FUNCTION %s RENAME TO %I', r.signature, v_impl_name);

      SELECT string_agg('$' || g.i::text, ', ' ORDER BY g.i)
      INTO v_call_args
      FROM generate_series(1, r.pronargs) AS g(i);
      v_call_args := COALESCE(v_call_args, '');

      IF r.prorettype = 'void'::regtype THEN
        v_body := format(
          'BEGIN PERFORM private.assert_aal2(); PERFORM private.%I(%s); RETURN; END',
          v_impl_name, v_call_args
        );
      ELSIF r.proretset THEN
        v_body := format(
          'BEGIN PERFORM private.assert_aal2(); RETURN QUERY SELECT * FROM private.%I(%s); END',
          v_impl_name, v_call_args
        );
      ELSE
        v_body := format(
          'BEGIN PERFORM private.assert_aal2(); RETURN private.%I(%s); END',
          v_impl_name, v_call_args
        );
      END IF;

      -- The guard reads the request JWT and MFA factor table, so immutable
      -- functions are conservatively downgraded to VOLATILE if ever encountered.
      v_volatility := CASE WHEN r.provolatile = 's' THEN 'STABLE' ELSE 'VOLATILE' END;
      v_strict_clause := CASE WHEN r.proisstrict THEN ' STRICT' ELSE '' END;

      EXECUTE format(
        'CREATE FUNCTION public.%I(%s) RETURNS %s LANGUAGE plpgsql %s%s SECURITY DEFINER SET search_path TO '''' AS %L',
        r.proname, r.arguments, r.result_type, v_volatility, v_strict_clause, v_body
      );

      EXECUTE format(
        'ALTER FUNCTION public.%I(%s) OWNER TO %I',
        r.proname, r.argument_types, r.owner_name
      );
      EXECUTE format(
        'REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC, anon',
        r.proname, r.argument_types
      );
      EXECUTE format(
        'GRANT EXECUTE ON FUNCTION public.%I(%s) TO authenticated, service_role',
        r.proname, r.argument_types
      );

      -- Keep authenticated EXECUTE on the private OID because existing RLS
      -- policies may still reference it by dependency. The private schema is
      -- not exposed through PostgREST; PUBLIC and anon are explicitly revoked.
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', r.signature);
    END LOOP;
  END IF;

  SELECT count(*) INTO v_remaining
  FROM pg_proc AS p
  JOIN pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prokind = 'f'
    AND p.prosecdef
    AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
    AND position('private.assert_aal2()' IN lower(pg_get_functiondef(p.oid))) = 0;

  IF v_remaining <> 0 THEN
    RAISE EXCEPTION 'AAL2 enforcement incomplete: % public SECURITY DEFINER RPCs remain unguarded', v_remaining;
  END IF;
END;
$migration$;

DROP TABLE pg_temp._shiqi_aal2_targets;

-- Add a RESTRICTIVE policy only to canonical public tables that currently
-- grant authenticated direct table or column access. Legacy and internal
-- tables have no direct grants and remain untouched.
DO $policies$
DECLARE
  v_table text;
  v_oid oid;
  v_has_access boolean;
  v_rls boolean;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'blocks',
    'channels',
    'dm_members',
    'event_interest',
    'friendships',
    'message_reactions',
    'messages',
    'profiles',
    'server_events',
    'server_members',
    'server_pins',
    'servers',
    'voice_members'
  ]
  LOOP
    v_oid := to_regclass(format('public.%I', v_table));
    IF v_oid IS NULL THEN
      CONTINUE;
    END IF;

    SELECT
      has_table_privilege('authenticated', v_oid, 'SELECT')
      OR has_any_column_privilege('authenticated', v_oid, 'SELECT')
      OR has_table_privilege('authenticated', v_oid, 'INSERT')
      OR has_any_column_privilege('authenticated', v_oid, 'INSERT')
      OR has_table_privilege('authenticated', v_oid, 'UPDATE')
      OR has_any_column_privilege('authenticated', v_oid, 'UPDATE')
      OR has_table_privilege('authenticated', v_oid, 'DELETE')
    INTO v_has_access;

    IF v_has_access THEN
      SELECT c.relrowsecurity INTO v_rls FROM pg_class AS c WHERE c.oid = v_oid;
      IF NOT COALESCE(v_rls, false) THEN
        RAISE EXCEPTION 'RLS must be enabled before AAL2 policy is installed on public.%', v_table;
      END IF;

      EXECUTE format('DROP POLICY IF EXISTS shiqi_aal2_guard ON public.%I', v_table);
      EXECUTE format(
        'CREATE POLICY shiqi_aal2_guard ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (private.aal2_satisfied()) WITH CHECK (private.aal2_satisfied())',
        v_table
      );
    END IF;
  END LOOP;

  IF to_regclass('storage.objects') IS NOT NULL THEN
    SELECT c.relrowsecurity INTO v_rls
    FROM pg_class AS c
    WHERE c.oid = to_regclass('storage.objects');
    IF NOT COALESCE(v_rls, false) THEN
      RAISE EXCEPTION 'RLS must be enabled on storage.objects before AAL2 policy is installed';
    END IF;

    DROP POLICY IF EXISTS shiqi_aal2_guard ON storage.objects;
    CREATE POLICY shiqi_aal2_guard
      ON storage.objects
      AS RESTRICTIVE
      FOR ALL
      TO authenticated
      USING (private.aal2_satisfied())
      WITH CHECK (private.aal2_satisfied());
  END IF;

  IF to_regclass('realtime.messages') IS NOT NULL THEN
    SELECT c.relrowsecurity INTO v_rls
    FROM pg_class AS c
    WHERE c.oid = to_regclass('realtime.messages');
    IF NOT COALESCE(v_rls, false) THEN
      RAISE EXCEPTION 'RLS must be enabled on realtime.messages before AAL2 policy is installed';
    END IF;

    DROP POLICY IF EXISTS shiqi_aal2_guard ON realtime.messages;
    CREATE POLICY shiqi_aal2_guard
      ON realtime.messages
      AS RESTRICTIVE
      FOR ALL
      TO authenticated
      USING (private.aal2_satisfied())
      WITH CHECK (private.aal2_satisfied());
  END IF;
END;
$policies$;

-- attachments is private and is gated for reads/writes by storage.objects.
-- avatars is intentionally public: public reads remain public by bucket design;
-- authenticated avatar writes are still subject to the restrictive policy.

NOTIFY pgrst, 'reload schema';
