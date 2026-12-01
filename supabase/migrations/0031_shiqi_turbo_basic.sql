-- Add the lower-priced Shiqi Turbo Basic tier while preserving the existing full Turbo plan codes.
alter table public.turbo_plans
  drop constraint if exists turbo_plans_code_check;

alter table public.turbo_plans
  add constraint turbo_plans_code_check
  check (code in ('basic_monthly','basic_annual','monthly','annual'));

insert into public.turbo_plans (code,name,duration_days,price_cents,currency,is_active)
values
  ('basic_monthly','Shiqi Turbo Básico Mensal',30,990,'BRL',true),
  ('basic_annual','Shiqi Turbo Básico Anual',365,9390,'BRL',true),
  ('monthly','Shiqi Turbo Mensal',30,2490,'BRL',true),
  ('annual','Shiqi Turbo Anual',365,23880,'BRL',true)
on conflict (code) do update
set name = excluded.name,
    duration_days = excluded.duration_days,
    price_cents = excluded.price_cents,
    currency = excluded.currency,
    is_active = excluded.is_active,
    updated_at = now();

-- Keep the premium entitlement separate from Basic. Catalog items can explicitly
-- declare whether Basic or full Turbo is the minimum subscription tier.
alter table public.turbo_catalog_items
  add column if not exists minimum_plan text not null default 'turbo'
  check (minimum_plan in ('basic','turbo'));

create or replace function public.has_active_turbo_basic()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.turbo_subscriptions s
    join public.turbo_plans p on p.id = s.plan_id
    where s.user_id = (select auth.uid())
      and p.code in ('basic_monthly','basic_annual')
      and s.status in ('active','cancel_at_period_end')
      and s.current_period_end > now()
  );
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
    join public.turbo_plans p on p.id = s.plan_id
    where s.user_id = (select auth.uid())
      and p.code in ('monthly','annual')
      and s.status in ('active','cancel_at_period_end')
      and s.current_period_end > now()
  );
$$;

create or replace function public.has_any_turbo()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select public.has_active_turbo_basic() or public.has_active_turbo();
$$;

-- Store purchases are independent of subscriptions: any authenticated user
-- may buy an active catalog item. Ownership is permanent unless refunded/revoked.
create or replace function public.turbo_can_purchase_item(p_item_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.turbo_catalog_items i
    where i.id = p_item_id
      and i.is_active
  );
$$;

-- Purchased items remain owned and equipable permanently, regardless of
-- Free, Turbo Básico, or full Turbo subscription status.
create or replace function public.turbo_can_access_item(p_item_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.turbo_purchases p
    where p.item_id = p_item_id
      and p.user_id = (select auth.uid())
      and p.revoked_at is null
  );
$$;

create or replace function public.turbo_can_equip_item(p_item_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select public.turbo_can_access_item(p_item_id);
$$;

drop policy if exists turbo_purchases_read_own_when_entitled on public.turbo_purchases;
create policy turbo_purchases_read_own_when_entitled on public.turbo_purchases
  for select to authenticated
  using (
    public.is_turbo_admin()
    or (
      user_id = (select auth.uid())
      and revoked_at is null
    )
  );

revoke all on function public.has_active_turbo_basic() from public, anon;
revoke all on function public.has_active_turbo() from public, anon;
revoke all on function public.has_any_turbo() from public, anon;
revoke all on function public.turbo_can_purchase_item(uuid) from public, anon;
revoke all on function public.turbo_can_access_item(uuid) from public, anon;
revoke all on function public.turbo_can_equip_item(uuid) from public, anon;
grant execute on function public.has_active_turbo_basic() to authenticated;
grant execute on function public.has_active_turbo() to authenticated;
grant execute on function public.has_any_turbo() to authenticated;
grant execute on function public.turbo_can_purchase_item(uuid) to authenticated;
grant execute on function public.turbo_can_access_item(uuid) to authenticated;
grant execute on function public.turbo_can_equip_item(uuid) to authenticated;
