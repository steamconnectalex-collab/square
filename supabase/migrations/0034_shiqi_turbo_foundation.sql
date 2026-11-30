-- Shiqi Turbo: plans, subscriptions, payments and premium-owned catalog items.
-- Prices are intentionally NULL until configured by an authorized administrator.

create table if not exists public.turbo_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code in ('monthly','annual')),
  name text not null,
  duration_days integer not null check (duration_days in (30,365)),
  price_cents bigint check (price_cents is null or price_cents >= 0),
  currency text not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  is_active boolean not null default false,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

insert into public.turbo_plans (code,name,duration_days,price_cents,currency,is_active)
values ('monthly','Shiqi Turbo Mensal',30,null,'BRL',false),
       ('annual','Shiqi Turbo Anual',365,null,'BRL',false)
on conflict (code) do nothing;

create table if not exists public.turbo_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.turbo_plans(id),
  status text not null default 'pending'
    check (status in ('pending','active','cancel_at_period_end','canceled','expired','past_due')),
  price_cents bigint not null check (price_cents >= 0),
  currency text not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_requested_at timestamptz,
  canceled_at timestamptz,
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (current_period_end is null or current_period_start is null or current_period_end > current_period_start)
);
create index if not exists turbo_subscriptions_user_status_idx
  on public.turbo_subscriptions(user_id,status,current_period_end desc);
create unique index if not exists turbo_subscriptions_provider_ref_idx
  on public.turbo_subscriptions(provider,provider_subscription_id)
  where provider is not null and provider_subscription_id is not null;

create table if not exists public.turbo_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  subscription_id uuid references public.turbo_subscriptions(id) on delete restrict,
  provider text not null,
  provider_event_id text not null,
  provider_payment_id text,
  amount_cents bigint not null check (amount_cents >= 0),
  currency text not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  status text not null check (status in ('pending','approved','failed','refunded','chargeback')),
  paid_at timestamptz,
  raw_event jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(provider,provider_event_id)
);
create unique index if not exists turbo_payments_provider_payment_idx
  on public.turbo_payments(provider,provider_payment_id)
  where provider_payment_id is not null;
create index if not exists turbo_payments_user_created_idx
  on public.turbo_payments(user_id,created_at desc);

create table if not exists public.turbo_catalog_items (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  description text not null default '',
  item_type text not null check (item_type in ('profile_badge','profile_effect','theme','sticker','feature','other')),
  requires_turbo boolean not null default true,
  is_active boolean not null default false,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.turbo_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  item_id uuid not null references public.turbo_catalog_items(id) on delete restrict,
  payment_id uuid references public.turbo_payments(id) on delete restrict,
  paid_amount_cents bigint not null default 0 check (paid_amount_cents >= 0),
  currency text not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  purchased_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique(user_id,item_id)
);
create index if not exists turbo_purchases_user_idx on public.turbo_purchases(user_id,purchased_at desc);

create table if not exists public.turbo_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  before_data jsonb not null default '{}'::jsonb,
  after_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.is_turbo_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
      or coalesce((auth.jwt() -> 'app_metadata' ->> 'is_admin') = 'true', false);
$$;

create or replace function public.has_active_turbo()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.turbo_subscriptions s
    where s.user_id = (select auth.uid())
      and s.status in ('active','cancel_at_period_end')
      and s.current_period_end > now()
  );
$$;

create or replace function public.turbo_can_access_item(p_item_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.turbo_catalog_items i
    join public.turbo_purchases p on p.item_id = i.id
    where i.id = p_item_id
      and p.user_id = (select auth.uid())
      and p.revoked_at is null
      and (not i.requires_turbo or public.has_active_turbo())
  );
$$;

alter table public.turbo_plans enable row level security;
alter table public.turbo_subscriptions enable row level security;
alter table public.turbo_payments enable row level security;
alter table public.turbo_catalog_items enable row level security;
alter table public.turbo_purchases enable row level security;
alter table public.turbo_admin_audit enable row level security;

drop policy if exists turbo_plans_read_active on public.turbo_plans;
create policy turbo_plans_read_active on public.turbo_plans
  for select to authenticated using (is_active or public.is_turbo_admin());
drop policy if exists turbo_plans_admin_manage on public.turbo_plans;
create policy turbo_plans_admin_manage on public.turbo_plans
  for all to authenticated using (public.is_turbo_admin()) with check (public.is_turbo_admin());

drop policy if exists turbo_subscriptions_read_own on public.turbo_subscriptions;
create policy turbo_subscriptions_read_own on public.turbo_subscriptions
  for select to authenticated using (user_id = (select auth.uid()) or public.is_turbo_admin());
drop policy if exists turbo_subscriptions_admin_manage on public.turbo_subscriptions;
create policy turbo_subscriptions_admin_manage on public.turbo_subscriptions
  for all to authenticated using (public.is_turbo_admin()) with check (public.is_turbo_admin());

drop policy if exists turbo_payments_admin_only on public.turbo_payments;
create policy turbo_payments_admin_only on public.turbo_payments
  for all to authenticated using (public.is_turbo_admin()) with check (public.is_turbo_admin());

drop policy if exists turbo_catalog_read_active on public.turbo_catalog_items;
create policy turbo_catalog_read_active on public.turbo_catalog_items
  for select to authenticated using (is_active or public.is_turbo_admin());
drop policy if exists turbo_catalog_admin_manage on public.turbo_catalog_items;
create policy turbo_catalog_admin_manage on public.turbo_catalog_items
  for all to authenticated using (public.is_turbo_admin()) with check (public.is_turbo_admin());

drop policy if exists turbo_purchases_read_own_when_entitled on public.turbo_purchases;
create policy turbo_purchases_read_own_when_entitled on public.turbo_purchases
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and revoked_at is null
    and exists (
      select 1 from public.turbo_catalog_items i
      where i.id = item_id
        and (not i.requires_turbo or public.has_active_turbo())
    )
  );
drop policy if exists turbo_purchases_admin_read on public.turbo_purchases;
create policy turbo_purchases_admin_read on public.turbo_purchases
  for select to authenticated using (public.is_turbo_admin());

drop policy if exists turbo_admin_audit_admin_read on public.turbo_admin_audit;
create policy turbo_admin_audit_admin_read on public.turbo_admin_audit
  for select to authenticated using (public.is_turbo_admin());

-- Explicit grants are required for new public-schema tables because Supabase no
-- longer automatically exposes newly-created tables through the Data API.
grant select on public.turbo_plans, public.turbo_catalog_items to authenticated;
grant select on public.turbo_subscriptions, public.turbo_purchases to authenticated;
grant select on public.turbo_payments, public.turbo_admin_audit to authenticated;
grant insert, update, delete on public.turbo_plans, public.turbo_catalog_items to authenticated;
grant insert, update, delete on public.turbo_subscriptions, public.turbo_payments,
  public.turbo_purchases, public.turbo_admin_audit to authenticated;
grant usage, select on sequence public.turbo_admin_audit_id_seq to authenticated;
revoke all on public.turbo_plans, public.turbo_subscriptions, public.turbo_payments,
  public.turbo_catalog_items, public.turbo_purchases, public.turbo_admin_audit from anon;

revoke all on function public.is_turbo_admin() from public, anon;
revoke all on function public.has_active_turbo() from public, anon;
revoke all on function public.turbo_can_access_item(uuid) from public, anon;
grant execute on function public.is_turbo_admin() to authenticated;
grant execute on function public.has_active_turbo() to authenticated;
grant execute on function public.turbo_can_access_item(uuid) to authenticated;
