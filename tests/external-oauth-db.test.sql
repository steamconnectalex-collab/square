\set ON_ERROR_STOP on

DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY);

\ir ../supabase/migrations/20261208210000_external_oauth_foundation.sql
\ir ../supabase/migrations/20261208220000_external_oauth_csrf_confirmation.sql

DO $$
DECLARE
  claimed_count integer;
  state_hash_value text := repeat('a', 64);
  expired_hash text := repeat('b', 64);
  pending_ticket text := repeat('c', 64);
  expired_ticket text := repeat('d', 64);
  pending_count integer;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.external_oauth_states'::regclass) THEN
    RAISE EXCEPTION 'RLS is disabled on external_oauth_states';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.external_connections'::regclass) THEN
    RAISE EXCEPTION 'RLS is disabled on external_connections';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.external_oauth_pending'::regclass) THEN
    RAISE EXCEPTION 'RLS is disabled on external_oauth_pending';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'external_connections' AND column_name = 'refresh_lock_until'
  ) THEN
    RAISE EXCEPTION 'refresh lock column is missing';
  END IF;
  IF has_table_privilege('anon', 'public.external_connections', 'SELECT') OR
     has_table_privilege('authenticated', 'public.external_connections', 'SELECT') OR
     has_table_privilege('anon', 'public.external_oauth_states', 'SELECT') OR
     has_table_privilege('anon', 'public.external_oauth_states', 'INSERT') OR
     has_table_privilege('anon', 'public.external_oauth_states', 'UPDATE') OR
     has_table_privilege('anon', 'public.external_oauth_states', 'DELETE') OR
     has_table_privilege('authenticated', 'public.external_oauth_states', 'SELECT') OR
     has_table_privilege('authenticated', 'public.external_oauth_states', 'INSERT') OR
     has_table_privilege('authenticated', 'public.external_oauth_states', 'UPDATE') OR
     has_table_privilege('authenticated', 'public.external_oauth_states', 'DELETE') OR
     has_table_privilege('anon', 'public.external_oauth_pending', 'SELECT') OR
     has_table_privilege('anon', 'public.external_oauth_pending', 'INSERT') OR
     has_table_privilege('authenticated', 'public.external_oauth_pending', 'SELECT') OR
     has_table_privilege('authenticated', 'public.external_oauth_pending', 'INSERT') THEN
    RAISE EXCEPTION 'public roles unexpectedly have direct table privileges';
  END IF;
  IF has_function_privilege('anon', 'public.claim_external_oauth_pending(text, uuid)', 'EXECUTE') OR
     has_function_privilege('authenticated', 'public.claim_external_oauth_pending(text, uuid)', 'EXECUTE') OR
     NOT has_function_privilege('service_role', 'public.claim_external_oauth_pending(text, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'OAuth pending claim function grants are incorrect';
  END IF;
  IF has_function_privilege('anon', 'public.claim_external_oauth_state(text)', 'EXECUTE') OR
     has_function_privilege('authenticated', 'public.claim_external_oauth_state(text)', 'EXECUTE') OR
     NOT has_function_privilege('service_role', 'public.claim_external_oauth_state(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'OAuth state claim function grants are incorrect';
  END IF;

  INSERT INTO auth.users(id) VALUES ('11111111-1111-4111-8111-111111111111') ON CONFLICT DO NOTHING;
  INSERT INTO public.external_oauth_states(state_hash, provider, user_id, verifier_ciphertext, expires_at)
  VALUES (state_hash_value, 'spotify', '11111111-1111-4111-8111-111111111111', 'ciphertext', now() + interval '5 minutes');
  SELECT count(*) INTO claimed_count FROM public.claim_external_oauth_state(state_hash_value);
  IF claimed_count <> 1 THEN RAISE EXCEPTION 'valid OAuth state was not claimed exactly once'; END IF;
  SELECT count(*) INTO claimed_count FROM public.claim_external_oauth_state(state_hash_value);
  IF claimed_count <> 0 THEN RAISE EXCEPTION 'OAuth state replay was not rejected'; END IF;

  INSERT INTO public.external_oauth_states(state_hash, provider, user_id, expires_at, created_at)
  VALUES (expired_hash, 'steam', '11111111-1111-4111-8111-111111111111', now() - interval '1 minute', now() - interval '2 minutes');
  SELECT count(*) INTO claimed_count FROM public.claim_external_oauth_state(expired_hash);
  IF claimed_count <> 0 THEN RAISE EXCEPTION 'expired OAuth state was accepted'; END IF;

  INSERT INTO public.external_oauth_pending(ticket_hash, user_id, provider, provider_user_id, display_name, expires_at)
  VALUES (pending_ticket, '11111111-1111-4111-8111-111111111111', 'spotify', 'spotify-user', 'Spotify User', now() + interval '5 minutes');
  SELECT count(*) INTO pending_count FROM public.claim_external_oauth_pending(pending_ticket, '22222222-2222-4222-8222-222222222222');
  IF pending_count <> 0 THEN RAISE EXCEPTION 'OAuth ticket was redeemable by a different Shiqi user'; END IF;
  SELECT count(*) INTO pending_count FROM public.claim_external_oauth_pending(pending_ticket, '11111111-1111-4111-8111-111111111111');
  IF pending_count <> 1 THEN RAISE EXCEPTION 'OAuth ticket could not be redeemed by its initiating user'; END IF;
  SELECT count(*) INTO pending_count FROM public.claim_external_oauth_pending(pending_ticket, '11111111-1111-4111-8111-111111111111');
  IF pending_count <> 0 THEN RAISE EXCEPTION 'OAuth confirmation ticket replay was not rejected'; END IF;

  INSERT INTO public.external_oauth_pending(ticket_hash, user_id, provider, provider_user_id, display_name, expires_at, created_at)
  VALUES (expired_ticket, '11111111-1111-4111-8111-111111111111', 'steam', '76561198000000000', 'Steam User', now() - interval '1 minute', now() - interval '2 minutes');
  SELECT count(*) INTO pending_count FROM public.claim_external_oauth_pending(expired_ticket, '11111111-1111-4111-8111-111111111111');
  IF pending_count <> 0 THEN RAISE EXCEPTION 'Expired OAuth confirmation ticket was accepted'; END IF;
END $$;

SELECT 'External OAuth database security tests: OK' AS result;
