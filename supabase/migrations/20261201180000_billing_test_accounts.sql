create table if not exists public.billing_test_accounts (
  provider text primary key check (provider = 'mercadopago'),
  provider_user_id text not null,
  email text not null,
  created_at timestamptz not null default now()
);

alter table public.billing_test_accounts enable row level security;
revoke all on table public.billing_test_accounts from anon, authenticated;
grant all on table public.billing_test_accounts to service_role;
