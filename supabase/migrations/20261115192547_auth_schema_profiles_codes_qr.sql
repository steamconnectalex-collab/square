-- Perfis dos usuários (1:1 com auth.users)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[a-z0-9._]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  birth_date date,
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index profiles_username_lower_key on public.profiles (lower(username));

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, marketing_opt_in) on public.profiles to authenticated;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Códigos de 6 caracteres enviados por e-mail (só o hash é guardado)
create table public.email_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  purpose text not null check (purpose in ('signup', 'reset')),
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index email_codes_lookup_idx on public.email_codes (email, purpose, created_at desc);
create index email_codes_expires_idx on public.email_codes (expires_at);

alter table public.email_codes enable row level security;
revoke all on public.email_codes from anon, authenticated;

-- Login por QR Code: o computador cria, um aparelho já logado aprova
create table public.qr_sessions (
  id uuid primary key default gen_random_uuid(),
  approve_hash text not null,
  poll_hash text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'consumed', 'denied')),
  approved_by uuid references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index qr_sessions_expires_idx on public.qr_sessions (expires_at);
create index qr_sessions_approved_by_idx on public.qr_sessions (approved_by);

alter table public.qr_sessions enable row level security;
revoke all on public.qr_sessions from anon, authenticated;

-- Buscas internas em auth.users, só para as funções de backend (service_role)
create or replace function public.get_auth_user_by_email(p_email text)
returns table (id uuid, email_confirmed boolean)
language sql
security definer
set search_path = ''
as $$
  select u.id, (u.email_confirmed_at is not null)
  from auth.users u
  where lower(u.email) = lower(p_email)
  limit 1
$$;

create or replace function public.get_login_email_by_username(p_username text)
returns text
language sql
security definer
set search_path = ''
as $$
  select u.email::text
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.username) = lower(p_username)
  limit 1
$$;

revoke execute on function public.get_auth_user_by_email(text) from public, anon, authenticated;
revoke execute on function public.get_login_email_by_username(text) from public, anon, authenticated;
grant execute on function public.get_auth_user_by_email(text) to service_role;
grant execute on function public.get_login_email_by_username(text) to service_role;
