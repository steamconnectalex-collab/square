-- External account connections. OAuth credentials and provider tokens never enter the browser.


create table if not exists public.external_oauth_states (
  state_hash text primary key,
  provider text not null check (provider in ('twitch','spotify','youtube','steam')),
  user_id uuid not null references auth.users(id) on delete cascade,
  verifier_ciphertext text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at > created_at)
);

create index if not exists external_oauth_states_expiry_idx
  on public.external_oauth_states (expires_at);

create index if not exists external_oauth_states_user_created_idx
  on public.external_oauth_states (user_id, created_at desc);

create table if not exists public.external_connections (
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('twitch','spotify','youtube','steam')),
  provider_user_id text not null,
  display_name text not null,
  avatar_url text,
  profile_url text,
  scopes text[] not null default '{}',
  access_token_ciphertext text,
  refresh_token_ciphertext text,
  token_expires_at timestamptz,
  refresh_lock_until timestamptz,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider),
  unique (provider, provider_user_id)
);

alter table public.external_oauth_states enable row level security;
alter table public.external_connections enable row level security;
revoke all on public.external_oauth_states from public, anon, authenticated;
revoke all on public.external_connections from public, anon, authenticated;
grant all on public.external_oauth_states to service_role;
grant all on public.external_connections to service_role;

create or replace function public.claim_external_oauth_state(p_state_hash text)
returns table(provider text, user_id uuid, verifier_ciphertext text)
language sql
security definer
set search_path = ''
as $$
  delete from public.external_oauth_states s
   where s.state_hash = p_state_hash
     and s.expires_at > now()
  returning s.provider, s.user_id, s.verifier_ciphertext;
$$;

revoke all on function public.claim_external_oauth_state(text) from public, anon, authenticated;
grant execute on function public.claim_external_oauth_state(text) to service_role;

create or replace function public.cleanup_external_oauth_states()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare removed integer;
begin
  delete from public.external_oauth_states where expires_at <= now();
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.cleanup_external_oauth_states() from public, anon, authenticated;
grant execute on function public.cleanup_external_oauth_states() to service_role;
