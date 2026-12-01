-- The Turbo foundation already created this exact unique index.
-- Keep the canonical index and remove the duplicate added by the store hardening.
drop index if exists public.turbo_payments_provider_payment_unique_idx;
