create table if not exists public.mfa_security_notifications (
  user_id uuid not null references auth.users(id) on delete cascade,
  factor_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, factor_id)
);
alter table public.mfa_security_notifications enable row level security;
revoke all on table public.mfa_security_notifications from anon, authenticated;
grant all on table public.mfa_security_notifications to service_role;
