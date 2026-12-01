-- Enforce payment and pending-checkout idempotency at the database boundary.
create unique index if not exists turbo_payments_provider_payment_unique_idx
  on public.turbo_payments(provider, provider_payment_id)
  where provider_payment_id is not null;

create unique index if not exists turbo_store_orders_one_pending_per_item_idx
  on public.turbo_store_orders(user_id, item_id)
  where status = 'pending';

create unique index if not exists turbo_store_orders_provider_preference_unique_idx
  on public.turbo_store_orders(provider, provider_preference_id)
  where provider_preference_id is not null;
