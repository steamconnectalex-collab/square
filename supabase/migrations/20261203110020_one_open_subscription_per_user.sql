-- Enforce the one-pending-or-active-subscription rule at the database boundary.
-- A prior read confirmed there are no users with more than one matching row.
create unique index if not exists billing_subscriptions_one_open_per_user_idx
  on public.billing_subscriptions (user_id)
  where status in ('pending', 'authorized', 'paused');
