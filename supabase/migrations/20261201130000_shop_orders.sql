-- Pedidos individuais da Loja Shiqi (Checkout Pro em ambiente de teste).
-- O inventário só é concedido pelo webhook após consulta e validação do pagamento.

create table if not exists public.shop_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null,
  item_type text not null check (item_type in ('decor', 'plate', 'effect', 'frame', 'pack')),
  item_title text not null,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'BRL' check (currency = 'BRL'),
  provider_status text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled', 'refunded', 'charged_back', 'failed')),
  provider_preference_id text unique,
  provider_payment_id text unique,
  checkout_url text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists shop_orders_user_created_idx
  on public.shop_orders (user_id, created_at desc);
create index if not exists shop_orders_pending_item_idx
  on public.shop_orders (user_id, item_id, status);
create unique index if not exists shop_orders_one_pending_per_item_idx
  on public.shop_orders (user_id, item_id)
  where status = 'pending';

alter table public.shop_orders enable row level security;
drop policy if exists shop_orders_read_own on public.shop_orders;
create policy shop_orders_read_own on public.shop_orders
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.shop_orders from anon, authenticated;
grant select on public.shop_orders to authenticated;
