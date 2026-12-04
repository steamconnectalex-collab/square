alter table public.billing_webhook_events
  add column if not exists processing_started_at timestamptz,
  add column if not exists attempt_count integer not null default 0;

create or replace function public.claim_billing_webhook_event(
  p_event_key text,
  p_lease_seconds integer default 120
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  claimed_rows integer;
  lease_seconds integer := greatest(30, least(coalesce(p_lease_seconds, 120), 600));
begin
  update public.billing_webhook_events
  set processing_started_at = pg_catalog.now(),
      attempt_count = attempt_count + 1
  where event_key = p_event_key
    and processed_at is null
    and (
      processing_started_at is null
      or processing_started_at < pg_catalog.now() - pg_catalog.make_interval(secs => lease_seconds)
    );

  get diagnostics claimed_rows = row_count;
  return claimed_rows = 1;
end;
$$;

revoke all on function public.claim_billing_webhook_event(text, integer) from public;
revoke all on function public.claim_billing_webhook_event(text, integer) from anon, authenticated;
grant execute on function public.claim_billing_webhook_event(text, integer) to service_role;
