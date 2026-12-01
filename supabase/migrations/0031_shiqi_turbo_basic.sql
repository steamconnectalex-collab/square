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
