-- One-time Shiqi Store purchases. Ownership is permanent after confirmed payment.
alter table public.turbo_catalog_items
  add column if not exists price_cents bigint,
  add column if not exists currency text not null default 'BRL';

alter table public.turbo_catalog_items
  drop constraint if exists turbo_catalog_items_price_cents_check;
alter table public.turbo_catalog_items
  add constraint turbo_catalog_items_price_cents_check
  check (price_cents is null or price_cents > 0);

alter table public.turbo_catalog_items
  drop constraint if exists turbo_catalog_items_currency_check;
alter table public.turbo_catalog_items
  add constraint turbo_catalog_items_currency_check
  check (currency ~ '^[A-Z]{3}$');

create table if not exists public.turbo_store_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  item_id uuid not null references public.turbo_catalog_items(id) on delete restrict,
  sku text not null,
  status text not null default 'pending'
    check (status in ('pending','paid','failed','canceled','refunded','chargeback')),
  provider text not null check (provider = 'mercadopago'),
  provider_preference_id text,
  provider_payment_id text,
  payment_id uuid references public.turbo_payments(id) on delete restrict,
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists turbo_store_orders_user_created_idx
  on public.turbo_store_orders(user_id,created_at desc);
create unique index if not exists turbo_store_orders_provider_payment_idx
  on public.turbo_store_orders(provider,provider_payment_id)
  where provider_payment_id is not null;
create index if not exists turbo_store_orders_item_status_idx
  on public.turbo_store_orders(item_id,status);

alter table public.turbo_store_orders enable row level security;
revoke all on public.turbo_store_orders from anon, authenticated;

drop policy if exists turbo_catalog_read_active on public.turbo_catalog_items;
create policy turbo_catalog_read_active on public.turbo_catalog_items
  for select to authenticated
  using ((is_active and price_cents is not null) or public.is_turbo_admin());

-- Purchased item ownership is independent of subscription status.
drop policy if exists turbo_purchases_read_own_when_entitled on public.turbo_purchases;
create policy turbo_purchases_read_own_when_entitled on public.turbo_purchases
  for select to authenticated
  using (public.is_turbo_admin() or (user_id = (select auth.uid()) and revoked_at is null));

grant select on public.turbo_catalog_items, public.turbo_purchases to authenticated;
