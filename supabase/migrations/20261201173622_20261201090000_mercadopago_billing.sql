-- Shiqi billing: Mercado Pago recurring subscriptions and payment audit.
create table if not exists public.billing_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null default 'mercadopago' check (provider = 'mercadopago'),
  provider_preapproval_id text unique,
  external_reference text not null unique,
  plan_code text not null check (plan_code in ('turbo_basic','turbo')),
  billing_period text not null check (billing_period in ('month','year')),
  amount numeric(10,2) not null check (amount > 0),
  currency text not null default 'BRL' check (currency = 'BRL'),
  status text not null default 'pending' check (status in ('pending','authorized','paused','cancelled','canceled','expired','rejected')),
  checkout_url text,
  next_payment_date timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists billing_subscriptions_user_status_idx
  on public.billing_subscriptions(user_id, status);

create table if not exists public.billing_payments (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.billing_subscriptions(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_invoice_id text not null unique,
  provider_transaction_id text,
  status text not null,
  amount numeric(10,2) not null,
  currency text not null default 'BRL',
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists billing_payments_user_created_idx
  on public.billing_payments(user_id, created_at desc);

create table if not exists public.billing_webhook_events (
  event_key text primary key,
  event_type text not null,
  resource_id text not null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

alter table public.billing_subscriptions enable row level security;
alter table public.billing_payments enable row level security;
alter table public.billing_webhook_events enable row level security;

revoke all on public.billing_subscriptions from anon, authenticated;
revoke all on public.billing_payments from anon, authenticated;
revoke all on public.billing_webhook_events from anon, authenticated;

comment on table public.billing_subscriptions is 'Assinaturas recorrentes Shiqi; escrita exclusiva do backend.';
comment on table public.billing_payments is 'Faturas/pagamentos confirmados pelo Mercado Pago; escrita exclusiva do backend.';
comment on table public.billing_webhook_events is 'Inbox idempotente de webhooks Mercado Pago; escrita exclusiva do backend.';
