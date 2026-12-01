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
grant all on public.turbo_store_orders to service_role;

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

-- Seed the purchasable catalogue represented in site/loja.js (Pontos-only rewards are excluded).
insert into public.turbo_catalog_items (sku,name,description,item_type,requires_turbo,is_active,price_cents,currency,metadata)
values
('neo-k0','3x Pacote Sakura Néon','Item permanente da coleção Cidade Neon','other',false,true,4999,'BRL','{"store_type":"pack","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Vermelho","accents":["#8F7BD8","#E897AB","#7DB8CF"]}'::jsonb),
('neo-d0','Sakura Néon','Item permanente da coleção Cidade Neon','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Vermelho","accents":["#8F7BD8","#E897AB","#7DB8CF"]}'::jsonb),
('neo-e0','Sakura Néon','Item permanente da coleção Cidade Neon','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Vermelho","accents":["#8F7BD8","#E897AB","#7DB8CF"]}'::jsonb),
('neo-f0','Sakura Néon','Item permanente da coleção Cidade Neon','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Vermelho","accents":["#8F7BD8","#E897AB","#7DB8CF"]}'::jsonb),
('neo-p0','Sakura Néon','Item permanente da coleção Cidade Neon','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Vermelho","accents":["#8F7BD8","#E897AB","#7DB8CF"]}'::jsonb),
('neo-k1','4x Pacote Pulso Elétrico','Item permanente da coleção Cidade Neon','other',false,true,7290,'BRL','{"store_type":"pack","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Amarelo","accents":["#E897AB","#7DB8CF","#8F7BD8"]}'::jsonb),
('neo-d1','Pulso Elétrico','Item permanente da coleção Cidade Neon','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Amarelo","accents":["#E897AB","#7DB8CF","#8F7BD8"]}'::jsonb),
('neo-e1','Pulso Elétrico','Item permanente da coleção Cidade Neon','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Amarelo","accents":["#E897AB","#7DB8CF","#8F7BD8"]}'::jsonb),
('neo-f1','Pulso Elétrico','Item permanente da coleção Cidade Neon','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Amarelo","accents":["#E897AB","#7DB8CF","#8F7BD8"]}'::jsonb),
('neo-p1','Pulso Elétrico','Item permanente da coleção Cidade Neon','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Amarelo","accents":["#E897AB","#7DB8CF","#8F7BD8"]}'::jsonb),
('neo-k2','3x Pacote Garota do Metrô','Item permanente da coleção Cidade Neon','other',false,true,4999,'BRL','{"store_type":"pack","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Roxo","accents":["#7DB8CF","#8F7BD8","#E897AB"]}'::jsonb),
('neo-d2','Garota do Metrô','Item permanente da coleção Cidade Neon','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Roxo","accents":["#7DB8CF","#8F7BD8","#E897AB"]}'::jsonb),
('neo-e2','Garota do Metrô','Item permanente da coleção Cidade Neon','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Roxo","accents":["#7DB8CF","#8F7BD8","#E897AB"]}'::jsonb),
('neo-f2','Garota do Metrô','Item permanente da coleção Cidade Neon','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Roxo","accents":["#7DB8CF","#8F7BD8","#E897AB"]}'::jsonb),
('neo-p2','Garota do Metrô','Item permanente da coleção Cidade Neon','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Roxo","accents":["#7DB8CF","#8F7BD8","#E897AB"]}'::jsonb),
('neo-k3','2x Pacote Robô Gentil','Item permanente da coleção Cidade Neon','other',false,true,4099,'BRL','{"store_type":"pack","collection_id":"neo","collection_name":"Cidade Neon","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#8F7BD8","#E897AB","#7DB8CF"]}'::jsonb),
('neo-d3','Robô Gentil','Item permanente da coleção Cidade Neon','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"neo","collection_name":"Cidade Neon","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#8F7BD8","#E897AB","#7DB8CF"]}'::jsonb),
('neo-e3','Robô Gentil','Item permanente da coleção Cidade Neon','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"neo","collection_name":"Cidade Neon","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#8F7BD8","#E897AB","#7DB8CF"]}'::jsonb),
('neo-f3','Robô Gentil','Item permanente da coleção Cidade Neon','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"neo","collection_name":"Cidade Neon","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#8F7BD8","#E897AB","#7DB8CF"]}'::jsonb),
('neo-p3','Robô Gentil','Item permanente da coleção Cidade Neon','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"neo","collection_name":"Cidade Neon","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#8F7BD8","#E897AB","#7DB8CF"]}'::jsonb),
('neo-d4','Chuva Rosa','Item permanente da coleção Cidade Neon','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Roxo","accents":["#E897AB","#7DB8CF","#8F7BD8"]}'::jsonb),
('neo-e4','Chuva Rosa','Item permanente da coleção Cidade Neon','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Roxo","accents":["#E897AB","#7DB8CF","#8F7BD8"]}'::jsonb),
('neo-f4','Chuva Rosa','Item permanente da coleção Cidade Neon','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Roxo","accents":["#E897AB","#7DB8CF","#8F7BD8"]}'::jsonb),
('neo-p4','Chuva Rosa','Item permanente da coleção Cidade Neon','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Roxo","accents":["#E897AB","#7DB8CF","#8F7BD8"]}'::jsonb),
('neo-d5','Ciberlua','Item permanente da coleção Cidade Neon','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Amarelo","accents":["#7DB8CF","#8F7BD8","#E897AB"]}'::jsonb),
('neo-e5','Ciberlua','Item permanente da coleção Cidade Neon','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Amarelo","accents":["#7DB8CF","#8F7BD8","#E897AB"]}'::jsonb),
('neo-f5','Ciberlua','Item permanente da coleção Cidade Neon','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Amarelo","accents":["#7DB8CF","#8F7BD8","#E897AB"]}'::jsonb),
('neo-p5','Ciberlua','Item permanente da coleção Cidade Neon','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"neo","collection_name":"Cidade Neon","theme":"Ficção Científica","color":"Amarelo","accents":["#7DB8CF","#8F7BD8","#E897AB"]}'::jsonb),
('duelo-k0','3x Pacote Máscara Escarlate','Item permanente da coleção Duelo de Heróis','other',false,true,7290,'BRL','{"store_type":"pack","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Laranja","accents":["#D9697A","#EBBA6C","#33333A"]}'::jsonb),
('duelo-d0','Máscara Escarlate','Item permanente da coleção Duelo de Heróis','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Laranja","accents":["#D9697A","#EBBA6C","#33333A"]}'::jsonb),
('duelo-e0','Máscara Escarlate','Item permanente da coleção Duelo de Heróis','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Laranja","accents":["#D9697A","#EBBA6C","#33333A"]}'::jsonb),
('duelo-f0','Máscara Escarlate','Item permanente da coleção Duelo de Heróis','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Laranja","accents":["#D9697A","#EBBA6C","#33333A"]}'::jsonb),
('duelo-p0','Máscara Escarlate','Item permanente da coleção Duelo de Heróis','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Laranja","accents":["#D9697A","#EBBA6C","#33333A"]}'::jsonb),
('duelo-k1','4x Pacote Garra Dourada','Item permanente da coleção Duelo de Heróis','other',false,true,4999,'BRL','{"store_type":"pack","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Preto","accents":["#EBBA6C","#33333A","#D9697A"]}'::jsonb),
('duelo-d1','Garra Dourada','Item permanente da coleção Duelo de Heróis','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Preto","accents":["#EBBA6C","#33333A","#D9697A"]}'::jsonb),
('duelo-e1','Garra Dourada','Item permanente da coleção Duelo de Heróis','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Preto","accents":["#EBBA6C","#33333A","#D9697A"]}'::jsonb),
('duelo-f1','Garra Dourada','Item permanente da coleção Duelo de Heróis','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Preto","accents":["#EBBA6C","#33333A","#D9697A"]}'::jsonb),
('duelo-p1','Garra Dourada','Item permanente da coleção Duelo de Heróis','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Preto","accents":["#EBBA6C","#33333A","#D9697A"]}'::jsonb),
('duelo-k2','3x Pacote Capa Rubra','Item permanente da coleção Duelo de Heróis','other',false,true,4099,'BRL','{"store_type":"pack","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Verde","accents":["#33333A","#D9697A","#EBBA6C"]}'::jsonb),
('duelo-d2','Capa Rubra','Item permanente da coleção Duelo de Heróis','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Verde","accents":["#33333A","#D9697A","#EBBA6C"]}'::jsonb),
('duelo-e2','Capa Rubra','Item permanente da coleção Duelo de Heróis','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Verde","accents":["#33333A","#D9697A","#EBBA6C"]}'::jsonb),
('duelo-f2','Capa Rubra','Item permanente da coleção Duelo de Heróis','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Verde","accents":["#33333A","#D9697A","#EBBA6C"]}'::jsonb),
('duelo-p2','Capa Rubra','Item permanente da coleção Duelo de Heróis','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Verde","accents":["#33333A","#D9697A","#EBBA6C"]}'::jsonb),
('duelo-k3','2x Pacote Lâmina Gêmea','Item permanente da coleção Duelo de Heróis','other',false,true,4999,'BRL','{"store_type":"pack","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Fantasia","color":"Roxo","accents":["#D9697A","#EBBA6C","#33333A"]}'::jsonb),
('duelo-d3','Lâmina Gêmea','Item permanente da coleção Duelo de Heróis','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Fantasia","color":"Roxo","accents":["#D9697A","#EBBA6C","#33333A"]}'::jsonb),
('duelo-e3','Lâmina Gêmea','Item permanente da coleção Duelo de Heróis','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Fantasia","color":"Roxo","accents":["#D9697A","#EBBA6C","#33333A"]}'::jsonb),
('duelo-f3','Lâmina Gêmea','Item permanente da coleção Duelo de Heróis','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Fantasia","color":"Roxo","accents":["#D9697A","#EBBA6C","#33333A"]}'::jsonb),
('duelo-p3','Lâmina Gêmea','Item permanente da coleção Duelo de Heróis','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Fantasia","color":"Roxo","accents":["#D9697A","#EBBA6C","#33333A"]}'::jsonb),
('duelo-d4','Escudo Solar','Item permanente da coleção Duelo de Heróis','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Roxo","accents":["#EBBA6C","#33333A","#D9697A"]}'::jsonb),
('duelo-e4','Escudo Solar','Item permanente da coleção Duelo de Heróis','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Roxo","accents":["#EBBA6C","#33333A","#D9697A"]}'::jsonb),
('duelo-f4','Escudo Solar','Item permanente da coleção Duelo de Heróis','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Roxo","accents":["#EBBA6C","#33333A","#D9697A"]}'::jsonb),
('duelo-p4','Escudo Solar','Item permanente da coleção Duelo de Heróis','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Roxo","accents":["#EBBA6C","#33333A","#D9697A"]}'::jsonb),
('duelo-d5','Herói Anônimo','Item permanente da coleção Duelo de Heróis','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Vermelho","accents":["#33333A","#D9697A","#EBBA6C"]}'::jsonb),
('duelo-e5','Herói Anônimo','Item permanente da coleção Duelo de Heróis','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Vermelho","accents":["#33333A","#D9697A","#EBBA6C"]}'::jsonb),
('duelo-f5','Herói Anônimo','Item permanente da coleção Duelo de Heróis','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Vermelho","accents":["#33333A","#D9697A","#EBBA6C"]}'::jsonb),
('duelo-p5','Herói Anônimo','Item permanente da coleção Duelo de Heróis','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"duelo","collection_name":"Duelo de Heróis","theme":"Jogos","color":"Vermelho","accents":["#33333A","#D9697A","#EBBA6C"]}'::jsonb),
('noite-k0','3x Pacote Lua Negra','Item permanente da coleção Noite Sombria','other',false,true,4999,'BRL','{"store_type":"pack","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Branco","accents":["#55555F","#E8A06B","#9D8CCF"]}'::jsonb),
('noite-d0','Lua Negra','Item permanente da coleção Noite Sombria','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Branco","accents":["#55555F","#E8A06B","#9D8CCF"]}'::jsonb),
('noite-e0','Lua Negra','Item permanente da coleção Noite Sombria','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Branco","accents":["#55555F","#E8A06B","#9D8CCF"]}'::jsonb),
('noite-f0','Lua Negra','Item permanente da coleção Noite Sombria','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Branco","accents":["#55555F","#E8A06B","#9D8CCF"]}'::jsonb),
('noite-p0','Lua Negra','Item permanente da coleção Noite Sombria','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Branco","accents":["#55555F","#E8A06B","#9D8CCF"]}'::jsonb),
('noite-k1','4x Pacote Teias de Sangue','Item permanente da coleção Noite Sombria','other',false,true,4099,'BRL','{"store_type":"pack","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Rosa","accents":["#E8A06B","#9D8CCF","#55555F"]}'::jsonb),
('noite-d1','Teias de Sangue','Item permanente da coleção Noite Sombria','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Rosa","accents":["#E8A06B","#9D8CCF","#55555F"]}'::jsonb),
('noite-e1','Teias de Sangue','Item permanente da coleção Noite Sombria','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Rosa","accents":["#E8A06B","#9D8CCF","#55555F"]}'::jsonb),
('noite-f1','Teias de Sangue','Item permanente da coleção Noite Sombria','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Rosa","accents":["#E8A06B","#9D8CCF","#55555F"]}'::jsonb),
('noite-p1','Teias de Sangue','Item permanente da coleção Noite Sombria','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Rosa","accents":["#E8A06B","#9D8CCF","#55555F"]}'::jsonb),
('noite-k2','3x Pacote Corvos da Lua','Item permanente da coleção Noite Sombria','other',false,true,4999,'BRL','{"store_type":"pack","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Laranja","accents":["#9D8CCF","#55555F","#E8A06B"]}'::jsonb),
('noite-d2','Corvos da Lua','Item permanente da coleção Noite Sombria','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Laranja","accents":["#9D8CCF","#55555F","#E8A06B"]}'::jsonb),
('noite-e2','Corvos da Lua','Item permanente da coleção Noite Sombria','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Laranja","accents":["#9D8CCF","#55555F","#E8A06B"]}'::jsonb),
('noite-f2','Corvos da Lua','Item permanente da coleção Noite Sombria','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Laranja","accents":["#9D8CCF","#55555F","#E8A06B"]}'::jsonb),
('noite-p2','Corvos da Lua','Item permanente da coleção Noite Sombria','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Laranja","accents":["#9D8CCF","#55555F","#E8A06B"]}'::jsonb),
('noite-k3','2x Pacote A Entidade','Item permanente da coleção Noite Sombria','other',false,true,7290,'BRL','{"store_type":"pack","collection_id":"noite","collection_name":"Noite Sombria","theme":"Ficção Científica","color":"Vermelho","accents":["#55555F","#E8A06B","#9D8CCF"]}'::jsonb),
('noite-d3','A Entidade','Item permanente da coleção Noite Sombria','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"noite","collection_name":"Noite Sombria","theme":"Ficção Científica","color":"Vermelho","accents":["#55555F","#E8A06B","#9D8CCF"]}'::jsonb),
('noite-e3','A Entidade','Item permanente da coleção Noite Sombria','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"noite","collection_name":"Noite Sombria","theme":"Ficção Científica","color":"Vermelho","accents":["#55555F","#E8A06B","#9D8CCF"]}'::jsonb),
('noite-f3','A Entidade','Item permanente da coleção Noite Sombria','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"noite","collection_name":"Noite Sombria","theme":"Ficção Científica","color":"Vermelho","accents":["#55555F","#E8A06B","#9D8CCF"]}'::jsonb),
('noite-p3','A Entidade','Item permanente da coleção Noite Sombria','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"noite","collection_name":"Noite Sombria","theme":"Ficção Científica","color":"Vermelho","accents":["#55555F","#E8A06B","#9D8CCF"]}'::jsonb),
('noite-d4','Ganchos Rubros','Item permanente da coleção Noite Sombria','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Verde","accents":["#E8A06B","#9D8CCF","#55555F"]}'::jsonb),
('noite-e4','Ganchos Rubros','Item permanente da coleção Noite Sombria','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Verde","accents":["#E8A06B","#9D8CCF","#55555F"]}'::jsonb),
('noite-f4','Ganchos Rubros','Item permanente da coleção Noite Sombria','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Verde","accents":["#E8A06B","#9D8CCF","#55555F"]}'::jsonb),
('noite-p4','Ganchos Rubros','Item permanente da coleção Noite Sombria','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Verde","accents":["#E8A06B","#9D8CCF","#55555F"]}'::jsonb),
('noite-d5','Névoa de Outono','Item permanente da coleção Noite Sombria','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Verde","accents":["#9D8CCF","#55555F","#E8A06B"]}'::jsonb),
('noite-e5','Névoa de Outono','Item permanente da coleção Noite Sombria','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Verde","accents":["#9D8CCF","#55555F","#E8A06B"]}'::jsonb),
('noite-f5','Névoa de Outono','Item permanente da coleção Noite Sombria','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Verde","accents":["#9D8CCF","#55555F","#E8A06B"]}'::jsonb),
('noite-p5','Névoa de Outono','Item permanente da coleção Noite Sombria','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"noite","collection_name":"Noite Sombria","theme":"Fantasia","color":"Verde","accents":["#9D8CCF","#55555F","#E8A06B"]}'::jsonb),
('festa-k0','3x Pacote Oferenda','Item permanente da coleção Festa das Flores','other',false,true,4099,'BRL','{"store_type":"pack","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Laranja","accents":["#E8A06B","#E897AB","#78BE9D"]}'::jsonb),
('festa-d0','Oferenda','Item permanente da coleção Festa das Flores','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Laranja","accents":["#E8A06B","#E897AB","#78BE9D"]}'::jsonb),
('festa-e0','Oferenda','Item permanente da coleção Festa das Flores','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Laranja","accents":["#E8A06B","#E897AB","#78BE9D"]}'::jsonb),
('festa-f0','Oferenda','Item permanente da coleção Festa das Flores','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Laranja","accents":["#E8A06B","#E897AB","#78BE9D"]}'::jsonb),
('festa-p0','Oferenda','Item permanente da coleção Festa das Flores','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Laranja","accents":["#E8A06B","#E897AB","#78BE9D"]}'::jsonb),
('festa-k1','4x Pacote Papel Picado','Item permanente da coleção Festa das Flores','other',false,true,4999,'BRL','{"store_type":"pack","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Azul","accents":["#E897AB","#78BE9D","#E8A06B"]}'::jsonb),
('festa-d1','Papel Picado','Item permanente da coleção Festa das Flores','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Azul","accents":["#E897AB","#78BE9D","#E8A06B"]}'::jsonb),
('festa-e1','Papel Picado','Item permanente da coleção Festa das Flores','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Azul","accents":["#E897AB","#78BE9D","#E8A06B"]}'::jsonb),
('festa-f1','Papel Picado','Item permanente da coleção Festa das Flores','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Azul","accents":["#E897AB","#78BE9D","#E8A06B"]}'::jsonb),
('festa-p1','Papel Picado','Item permanente da coleção Festa das Flores','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Azul","accents":["#E897AB","#78BE9D","#E8A06B"]}'::jsonb),
('festa-k2','3x Pacote Caveirinha','Item permanente da coleção Festa das Flores','other',false,true,7290,'BRL','{"store_type":"pack","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#78BE9D","#E8A06B","#E897AB"]}'::jsonb),
('festa-d2','Caveirinha','Item permanente da coleção Festa das Flores','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#78BE9D","#E8A06B","#E897AB"]}'::jsonb),
('festa-e2','Caveirinha','Item permanente da coleção Festa das Flores','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#78BE9D","#E8A06B","#E897AB"]}'::jsonb),
('festa-f2','Caveirinha','Item permanente da coleção Festa das Flores','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#78BE9D","#E8A06B","#E897AB"]}'::jsonb),
('festa-p2','Caveirinha','Item permanente da coleção Festa das Flores','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#78BE9D","#E8A06B","#E897AB"]}'::jsonb),
('festa-k3','2x Pacote Alebrije','Item permanente da coleção Festa das Flores','other',false,true,4999,'BRL','{"store_type":"pack","collection_id":"festa","collection_name":"Festa das Flores","theme":"Animais Selvagens e de Estimação","color":"Rosa","accents":["#E8A06B","#E897AB","#78BE9D"]}'::jsonb),
('festa-d3','Alebrije','Item permanente da coleção Festa das Flores','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"festa","collection_name":"Festa das Flores","theme":"Animais Selvagens e de Estimação","color":"Rosa","accents":["#E8A06B","#E897AB","#78BE9D"]}'::jsonb),
('festa-e3','Alebrije','Item permanente da coleção Festa das Flores','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"festa","collection_name":"Festa das Flores","theme":"Animais Selvagens e de Estimação","color":"Rosa","accents":["#E8A06B","#E897AB","#78BE9D"]}'::jsonb),
('festa-f3','Alebrije','Item permanente da coleção Festa das Flores','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"festa","collection_name":"Festa das Flores","theme":"Animais Selvagens e de Estimação","color":"Rosa","accents":["#E8A06B","#E897AB","#78BE9D"]}'::jsonb),
('festa-p3','Alebrije','Item permanente da coleção Festa das Flores','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"festa","collection_name":"Festa das Flores","theme":"Animais Selvagens e de Estimação","color":"Rosa","accents":["#E8A06B","#E897AB","#78BE9D"]}'::jsonb),
('festa-d4','Pétalas Douradas','Item permanente da coleção Festa das Flores','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Preto","accents":["#E897AB","#78BE9D","#E8A06B"]}'::jsonb),
('festa-e4','Pétalas Douradas','Item permanente da coleção Festa das Flores','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Preto","accents":["#E897AB","#78BE9D","#E8A06B"]}'::jsonb),
('festa-f4','Pétalas Douradas','Item permanente da coleção Festa das Flores','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Preto","accents":["#E897AB","#78BE9D","#E8A06B"]}'::jsonb),
('festa-p4','Pétalas Douradas','Item permanente da coleção Festa das Flores','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Preto","accents":["#E897AB","#78BE9D","#E8A06B"]}'::jsonb),
('festa-d5','Velas de Mel','Item permanente da coleção Festa das Flores','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Marrom","accents":["#78BE9D","#E8A06B","#E897AB"]}'::jsonb),
('festa-e5','Velas de Mel','Item permanente da coleção Festa das Flores','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Marrom","accents":["#78BE9D","#E8A06B","#E897AB"]}'::jsonb),
('festa-f5','Velas de Mel','Item permanente da coleção Festa das Flores','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Marrom","accents":["#78BE9D","#E8A06B","#E897AB"]}'::jsonb),
('festa-p5','Velas de Mel','Item permanente da coleção Festa das Flores','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"festa","collection_name":"Festa das Flores","theme":"Fofo e Aconchegante","color":"Marrom","accents":["#78BE9D","#E8A06B","#E897AB"]}'::jsonb),
('inverno-k0','3x Pacote Rei Abóbora','Item permanente da coleção Lenda do Inverno','other',false,true,4999,'BRL','{"store_type":"pack","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Branco","accents":["#7DB8CF","#9D8CCF","#F2F2F7"]}'::jsonb),
('inverno-d0','Rei Abóbora','Item permanente da coleção Lenda do Inverno','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Branco","accents":["#7DB8CF","#9D8CCF","#F2F2F7"]}'::jsonb),
('inverno-e0','Rei Abóbora','Item permanente da coleção Lenda do Inverno','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Branco","accents":["#7DB8CF","#9D8CCF","#F2F2F7"]}'::jsonb),
('inverno-f0','Rei Abóbora','Item permanente da coleção Lenda do Inverno','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Branco","accents":["#7DB8CF","#9D8CCF","#F2F2F7"]}'::jsonb),
('inverno-p0','Rei Abóbora','Item permanente da coleção Lenda do Inverno','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Branco","accents":["#7DB8CF","#9D8CCF","#F2F2F7"]}'::jsonb),
('inverno-k1','4x Pacote Poção da Sally','Item permanente da coleção Lenda do Inverno','other',false,true,7290,'BRL','{"store_type":"pack","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Laranja","accents":["#9D8CCF","#F2F2F7","#7DB8CF"]}'::jsonb),
('inverno-d1','Poção da Sally','Item permanente da coleção Lenda do Inverno','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Laranja","accents":["#9D8CCF","#F2F2F7","#7DB8CF"]}'::jsonb),
('inverno-e1','Poção da Sally','Item permanente da coleção Lenda do Inverno','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Laranja","accents":["#9D8CCF","#F2F2F7","#7DB8CF"]}'::jsonb),
('inverno-f1','Poção da Sally','Item permanente da coleção Lenda do Inverno','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Laranja","accents":["#9D8CCF","#F2F2F7","#7DB8CF"]}'::jsonb),
('inverno-p1','Poção da Sally','Item permanente da coleção Lenda do Inverno','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Laranja","accents":["#9D8CCF","#F2F2F7","#7DB8CF"]}'::jsonb),
('inverno-k2','3x Pacote Guardião Fantasma','Item permanente da coleção Lenda do Inverno','other',false,true,4999,'BRL','{"store_type":"pack","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Branco","accents":["#F2F2F7","#7DB8CF","#9D8CCF"]}'::jsonb),
('inverno-d2','Guardião Fantasma','Item permanente da coleção Lenda do Inverno','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Branco","accents":["#F2F2F7","#7DB8CF","#9D8CCF"]}'::jsonb),
('inverno-e2','Guardião Fantasma','Item permanente da coleção Lenda do Inverno','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Branco","accents":["#F2F2F7","#7DB8CF","#9D8CCF"]}'::jsonb),
('inverno-f2','Guardião Fantasma','Item permanente da coleção Lenda do Inverno','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Branco","accents":["#F2F2F7","#7DB8CF","#9D8CCF"]}'::jsonb),
('inverno-p2','Guardião Fantasma','Item permanente da coleção Lenda do Inverno','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Branco","accents":["#F2F2F7","#7DB8CF","#9D8CCF"]}'::jsonb),
('inverno-k3','2x Pacote Cão de Neve','Item permanente da coleção Lenda do Inverno','other',false,true,4099,'BRL','{"store_type":"pack","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Animais Selvagens e de Estimação","color":"Roxo","accents":["#7DB8CF","#9D8CCF","#F2F2F7"]}'::jsonb),
('inverno-d3','Cão de Neve','Item permanente da coleção Lenda do Inverno','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Animais Selvagens e de Estimação","color":"Roxo","accents":["#7DB8CF","#9D8CCF","#F2F2F7"]}'::jsonb),
('inverno-e3','Cão de Neve','Item permanente da coleção Lenda do Inverno','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Animais Selvagens e de Estimação","color":"Roxo","accents":["#7DB8CF","#9D8CCF","#F2F2F7"]}'::jsonb),
('inverno-f3','Cão de Neve','Item permanente da coleção Lenda do Inverno','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Animais Selvagens e de Estimação","color":"Roxo","accents":["#7DB8CF","#9D8CCF","#F2F2F7"]}'::jsonb),
('inverno-p3','Cão de Neve','Item permanente da coleção Lenda do Inverno','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Animais Selvagens e de Estimação","color":"Roxo","accents":["#7DB8CF","#9D8CCF","#F2F2F7"]}'::jsonb),
('inverno-d4','Lanterna Azul','Item permanente da coleção Lenda do Inverno','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Azul","accents":["#9D8CCF","#F2F2F7","#7DB8CF"]}'::jsonb),
('inverno-e4','Lanterna Azul','Item permanente da coleção Lenda do Inverno','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Azul","accents":["#9D8CCF","#F2F2F7","#7DB8CF"]}'::jsonb),
('inverno-f4','Lanterna Azul','Item permanente da coleção Lenda do Inverno','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Azul","accents":["#9D8CCF","#F2F2F7","#7DB8CF"]}'::jsonb),
('inverno-p4','Lanterna Azul','Item permanente da coleção Lenda do Inverno','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Azul","accents":["#9D8CCF","#F2F2F7","#7DB8CF"]}'::jsonb),
('inverno-d5','Coroa de Gelo','Item permanente da coleção Lenda do Inverno','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Azul","accents":["#F2F2F7","#7DB8CF","#9D8CCF"]}'::jsonb),
('inverno-e5','Coroa de Gelo','Item permanente da coleção Lenda do Inverno','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Azul","accents":["#F2F2F7","#7DB8CF","#9D8CCF"]}'::jsonb),
('inverno-f5','Coroa de Gelo','Item permanente da coleção Lenda do Inverno','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Azul","accents":["#F2F2F7","#7DB8CF","#9D8CCF"]}'::jsonb),
('inverno-p5','Coroa de Gelo','Item permanente da coleção Lenda do Inverno','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"inverno","collection_name":"Lenda do Inverno","theme":"Fantasia","color":"Azul","accents":["#F2F2F7","#7DB8CF","#9D8CCF"]}'::jsonb),
('lofi-k0','3x Pacote Vibrações de Plantas','Item permanente da coleção Vibes LoFi','other',false,true,7290,'BRL','{"store_type":"pack","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Vermelho","accents":["#78BE9D","#EBBA6C","#7DB8CF"]}'::jsonb),
('lofi-d0','Vibrações de Plantas','Item permanente da coleção Vibes LoFi','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Vermelho","accents":["#78BE9D","#EBBA6C","#7DB8CF"]}'::jsonb),
('lofi-e0','Vibrações de Plantas','Item permanente da coleção Vibes LoFi','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Vermelho","accents":["#78BE9D","#EBBA6C","#7DB8CF"]}'::jsonb),
('lofi-f0','Vibrações de Plantas','Item permanente da coleção Vibes LoFi','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Vermelho","accents":["#78BE9D","#EBBA6C","#7DB8CF"]}'::jsonb),
('lofi-p0','Vibrações de Plantas','Item permanente da coleção Vibes LoFi','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Vermelho","accents":["#78BE9D","#EBBA6C","#7DB8CF"]}'::jsonb),
('lofi-k1','4x Pacote Chromawave','Item permanente da coleção Vibes LoFi','other',false,true,4999,'BRL','{"store_type":"pack","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Azul","accents":["#EBBA6C","#7DB8CF","#78BE9D"]}'::jsonb),
('lofi-d1','Chromawave','Item permanente da coleção Vibes LoFi','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Azul","accents":["#EBBA6C","#7DB8CF","#78BE9D"]}'::jsonb),
('lofi-e1','Chromawave','Item permanente da coleção Vibes LoFi','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Azul","accents":["#EBBA6C","#7DB8CF","#78BE9D"]}'::jsonb),
('lofi-f1','Chromawave','Item permanente da coleção Vibes LoFi','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Azul","accents":["#EBBA6C","#7DB8CF","#78BE9D"]}'::jsonb),
('lofi-p1','Chromawave','Item permanente da coleção Vibes LoFi','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Azul","accents":["#EBBA6C","#7DB8CF","#78BE9D"]}'::jsonb),
('lofi-k2','3x Pacote Gato Aconchegante','Item permanente da coleção Vibes LoFi','other',false,true,4099,'BRL','{"store_type":"pack","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Preto","accents":["#7DB8CF","#78BE9D","#EBBA6C"]}'::jsonb),
('lofi-d2','Gato Aconchegante','Item permanente da coleção Vibes LoFi','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Preto","accents":["#7DB8CF","#78BE9D","#EBBA6C"]}'::jsonb),
('lofi-e2','Gato Aconchegante','Item permanente da coleção Vibes LoFi','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Preto","accents":["#7DB8CF","#78BE9D","#EBBA6C"]}'::jsonb),
('lofi-f2','Gato Aconchegante','Item permanente da coleção Vibes LoFi','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Preto","accents":["#7DB8CF","#78BE9D","#EBBA6C"]}'::jsonb),
('lofi-p2','Gato Aconchegante','Item permanente da coleção Vibes LoFi','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Preto","accents":["#7DB8CF","#78BE9D","#EBBA6C"]}'::jsonb),
('lofi-k3','2x Pacote Oásis','Item permanente da coleção Vibes LoFi','other',false,true,4999,'BRL','{"store_type":"pack","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Ficção Científica","color":"Vermelho","accents":["#78BE9D","#EBBA6C","#7DB8CF"]}'::jsonb),
('lofi-d3','Oásis','Item permanente da coleção Vibes LoFi','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Ficção Científica","color":"Vermelho","accents":["#78BE9D","#EBBA6C","#7DB8CF"]}'::jsonb),
('lofi-e3','Oásis','Item permanente da coleção Vibes LoFi','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Ficção Científica","color":"Vermelho","accents":["#78BE9D","#EBBA6C","#7DB8CF"]}'::jsonb),
('lofi-f3','Oásis','Item permanente da coleção Vibes LoFi','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Ficção Científica","color":"Vermelho","accents":["#78BE9D","#EBBA6C","#7DB8CF"]}'::jsonb),
('lofi-p3','Oásis','Item permanente da coleção Vibes LoFi','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Ficção Científica","color":"Vermelho","accents":["#78BE9D","#EBBA6C","#7DB8CF"]}'::jsonb),
('lofi-d4','Chá da Tarde','Item permanente da coleção Vibes LoFi','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Vermelho","accents":["#EBBA6C","#7DB8CF","#78BE9D"]}'::jsonb),
('lofi-e4','Chá da Tarde','Item permanente da coleção Vibes LoFi','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Vermelho","accents":["#EBBA6C","#7DB8CF","#78BE9D"]}'::jsonb),
('lofi-f4','Chá da Tarde','Item permanente da coleção Vibes LoFi','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Vermelho","accents":["#EBBA6C","#7DB8CF","#78BE9D"]}'::jsonb),
('lofi-p4','Chá da Tarde','Item permanente da coleção Vibes LoFi','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Vermelho","accents":["#EBBA6C","#7DB8CF","#78BE9D"]}'::jsonb),
('lofi-d5','Vinil Sonolento','Item permanente da coleção Vibes LoFi','sticker',false,true,2899,'BRL','{"store_type":"decor","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#7DB8CF","#78BE9D","#EBBA6C"]}'::jsonb),
('lofi-e5','Vinil Sonolento','Item permanente da coleção Vibes LoFi','profile_effect',false,true,2899,'BRL','{"store_type":"effect","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#7DB8CF","#78BE9D","#EBBA6C"]}'::jsonb),
('lofi-f5','Vinil Sonolento','Item permanente da coleção Vibes LoFi','theme',false,true,2899,'BRL','{"store_type":"frame","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#7DB8CF","#78BE9D","#EBBA6C"]}'::jsonb),
('lofi-p5','Vinil Sonolento','Item permanente da coleção Vibes LoFi','other',false,true,1900,'BRL','{"store_type":"plate","collection_id":"lofi","collection_name":"Vibes LoFi","theme":"Fofo e Aconchegante","color":"Amarelo","accents":["#7DB8CF","#78BE9D","#EBBA6C"]}'::jsonb)
on conflict (sku) do nothing;

-- Equipped cosmetics are account-bound and can only reference owned, non-revoked items.
create table if not exists public.turbo_equipped_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  slot text not null check (slot in ('profile_badge','profile_effect','profile_theme','avatar_decoration','nameplate')),
  item_id uuid not null references public.turbo_catalog_items(id) on delete restrict,
  equipped_at timestamptz not null default now(),
  primary key (user_id,slot)
);

alter table public.turbo_equipped_items enable row level security;
drop policy if exists turbo_equipped_read_own on public.turbo_equipped_items;
create policy turbo_equipped_read_own on public.turbo_equipped_items
  for select to authenticated using (true);
revoke all on public.turbo_equipped_items from anon, authenticated;
grant select on public.turbo_equipped_items to authenticated;
grant all on public.turbo_equipped_items to service_role;
grant all on public.turbo_catalog_items, public.turbo_purchases, public.turbo_payments to service_role;

-- Keep metadata readable for cosmetics already equipped, even if removed from sale.
drop policy if exists turbo_catalog_read_active on public.turbo_catalog_items;
create policy turbo_catalog_read_active on public.turbo_catalog_items
  for select to authenticated
  using (
    (is_active and price_cents is not null)
    or public.is_turbo_admin()
    or exists (
      select 1 from public.turbo_equipped_items e
      where e.item_id = turbo_catalog_items.id
    )
  );
