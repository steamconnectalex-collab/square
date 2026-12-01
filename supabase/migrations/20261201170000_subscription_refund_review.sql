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

-- Atualização da decisão e inclusão do evento na mesma transação.
create or replace function public.admin_decide_subscription_refund(
  p_request_id uuid,
  p_admin_user_id uuid,
  p_decision text,
  p_reason text default null
)
returns table(request_id uuid, new_status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_request public.subscription_refund_requests%rowtype;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'service_role_required' using errcode = '42501';
  end if;
  if p_decision not in ('approved','denied') then
    raise exception 'invalid_decision' using errcode = '22023';
  end if;
  if p_decision = 'denied' and char_length(trim(coalesce(p_reason,''))) < 5 then
    raise exception 'decision_reason_required' using errcode = '22023';
  end if;

  select * into current_request
    from public.subscription_refund_requests
   where id = p_request_id
   for update;
  if not found or current_request.status <> 'pending_review' then
    raise exception 'request_not_pending' using errcode = 'P0002';
  end if;
  if current_request.request_type = 'legal_withdrawal' and p_decision = 'denied' then
    raise exception 'legal_withdrawal_requires_separate_legal_review' using errcode = '42501';
  end if;

  update public.subscription_refund_requests
     set status = p_decision, decided_by = p_admin_user_id, decided_at = now(),
         decision_reason = nullif(trim(coalesce(p_reason,'')), ''),
         updated_at = now()
   where id = p_request_id;

  insert into public.subscription_refund_review_events
    (request_id, actor_user_id, event_type, reason, details)
  values
    (p_request_id, p_admin_user_id, p_decision, nullif(trim(coalesce(p_reason,'')), ''),
     jsonb_build_object('decision_source','admin_panel'));

  return query select p_request_id, p_decision;
end;
$$;
revoke all on function public.admin_decide_subscription_refund(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.admin_decide_subscription_refund(uuid,uuid,text,text) to service_role;


-- Criação transacional da solicitação e do primeiro evento de auditoria.
create or replace function public.create_subscription_refund_request(
  p_user_id uuid,
  p_subscription_id uuid,
  p_payment_id uuid,
  p_request_type text,
  p_reason text
)
returns table(request_id uuid, request_status text, request_type text, review_deadline_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  created public.subscription_refund_requests%rowtype;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'service_role_required' using errcode = '42501';
  end if;
  if p_request_type not in ('commercial','legal_withdrawal') then
    raise exception 'invalid_request_type' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_reason,''))) not between 5 and 2000 then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;

  insert into public.subscription_refund_requests
    (user_id, subscription_id, payment_id, plan_code, billing_period, amount, currency, request_type, reason)
  select s.user_id, s.id, p.id, s.plan_code, s.billing_period, p.amount, p.currency, p_request_type, trim(p_reason)
    from public.billing_subscriptions s
    join public.billing_payments p on p.subscription_id = s.id
   where s.id = p_subscription_id
     and s.user_id = p_user_id
     and s.plan_code = 'turbo'
     and p.id = p_payment_id
     and p.user_id = p_user_id
     and p.status = 'approved'
     and p.currency = 'BRL'
   returning * into created;

  if not found then
    raise exception 'eligible_payment_not_found' using errcode = 'P0002';
  end if;

  insert into public.subscription_refund_review_events
    (request_id, actor_user_id, event_type, reason, details)
  values
    (created.id, p_user_id, 'created', created.reason,
     jsonb_build_object('request_type', created.request_type, 'payment_id', created.payment_id));

  return query select created.id, created.status, created.request_type, created.review_deadline_at;
end;
$$;
revoke all on function public.create_subscription_refund_request(uuid,uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.create_subscription_refund_request(uuid,uuid,uuid,text,text) to service_role;
