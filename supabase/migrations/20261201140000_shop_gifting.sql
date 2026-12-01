-- Destinatário de presentes da Loja Shiqi.
-- user_id continua sendo o comprador; recipient_user_id recebe o item após pagamento aprovado.
alter table public.shop_orders
  add column if not exists recipient_user_id uuid references auth.users(id) on delete set null;

create index if not exists shop_orders_recipient_created_idx
  on public.shop_orders (recipient_user_id, created_at desc)
  where recipient_user_id is not null;

-- Um pedido pendente por item e destinatário. Compras próprias usam destinatário NULL.
drop index if exists public.shop_orders_one_pending_per_item_idx;
create unique index if not exists shop_orders_one_pending_per_item_recipient_idx
  on public.shop_orders (user_id, item_id, coalesce(recipient_user_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status = 'pending';
