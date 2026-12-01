-- Hardening for service-only store orders and equipped item lookups.
create index if not exists turbo_equipped_items_item_idx
  on public.turbo_equipped_items(item_id);

create index if not exists turbo_store_orders_payment_idx
  on public.turbo_store_orders(payment_id);

-- Orders are intentionally writable/readable only by the backend service role.
-- Explicit deny policy documents the default-deny boundary for client roles.
drop policy if exists turbo_store_orders_deny_clients on public.turbo_store_orders;
create policy turbo_store_orders_deny_clients
  on public.turbo_store_orders
  for all
  to anon, authenticated
  using (false)
  with check (false);
