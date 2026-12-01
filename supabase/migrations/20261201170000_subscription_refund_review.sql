-- Fila administrativa e trilha de auditoria para solicitações de reembolso do Turbo.
-- Acesso exclusivamente pelo backend service_role; não expõe dados financeiros via Data API.
create table if not exists public.subscription_refund_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  subscription_id uuid not null references public.billing_subscriptions(id) on delete restrict,
  payment_id uuid references public.billing_payments(id) on delete set null,
  plan_code text not null check (plan_code = 'turbo'),
  billing_period text not null check (billing_period in ('month','year')),
  amount numeric(10,2) not null check (amount > 0),
  currency text not null default 'BRL' check (currency = 'BRL'),
  request_type text not null default 'commercial' check (request_type in ('commercial','legal_withdrawal')),
  reason text not null check (char_length(trim(reason)) between 5 and 2000),
  status text not null default 'pending_review'
    check (status in ('pending_review','approved','denied','processing','refunded','failed')),
  requested_at timestamptz not null default now(),
  review_deadline_at timestamptz not null default (now() + interval '48 hours'),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  decision_reason text,
  benefit_access_until timestamptz,
  provider_refund_id text,
  provider_refund_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscription_refund_decision_consistency check (
    (status = 'pending_review' and decided_at is null and decided_by is null)
    or status <> 'pending_review'
  )
);
create index if not exists subscription_refund_user_history_idx
  on public.subscription_refund_requests(user_id, requested_at desc);
create index if not exists subscription_refund_queue_idx
  on public.subscription_refund_requests(status, requested_at asc);
create unique index if not exists subscription_refund_one_open_per_subscription
  on public.subscription_refund_requests(subscription_id)
  where status in ('pending_review','approved','processing');

create table if not exists public.subscription_refund_review_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.subscription_refund_requests(id) on delete restrict,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in ('created','approved','denied','processing','refunded','failed','note')),
  reason text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists subscription_refund_events_request_idx
  on public.subscription_refund_review_events(request_id, created_at asc);

alter table public.subscription_refund_requests enable row level security;
alter table public.subscription_refund_review_events enable row level security;
revoke all on public.subscription_refund_requests from anon, authenticated;
revoke all on public.subscription_refund_review_events from anon, authenticated;
grant all on public.subscription_refund_requests to service_role;
grant all on public.subscription_refund_review_events to service_role;

comment on table public.subscription_refund_requests is
  'Solicitações de reembolso do Turbo para análise administrativa; dados acessíveis somente pelo backend.';
comment on table public.subscription_refund_review_events is
  'Trilha append-only de decisões e eventos da análise de reembolso.';
