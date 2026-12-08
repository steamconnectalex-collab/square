-- External account connections. OAuth credentials and provider tokens never enter the browser.
create schema if not exists private;

create table if not exists private.external_oauth_states (
  state_hash text primary key,
  provider text not null check (provider in ('twitch','spotify','youtube','steam')),
  user_id uuid not null references auth.users(id) on delete cascade,
  verifier_ciphertext text,
  nonce text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at > created_at)
);

create index if not exists external_oauth_states_expiry_idx
  on private.external_oauth_states (expires_at);

create table if not exists private.external_connections (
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
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider),
  unique (provider, provider_user_id)
);

alter table private.external_oauth_states enable row level security;
alter table private.external_connections enable row level security;
revoke all on schema private from public, anon, authenticated;
revoke all on private.external_oauth_states from public, anon, authenticated;
revoke all on private.external_connections from public, anon, authenticated;
grant usage on schema private to service_role;
grant all on private.external_oauth_states to service_role;
grant all on private.external_connections to service_role;

create or replace function private.claim_external_oauth_state(p_state_hash text)
returns table(provider text, user_id uuid, verifier_ciphertext text, nonce text)
language sql
security definer
set search_path = ''
as $$
  delete from private.external_oauth_states s
   where s.state_hash = p_state_hash
     and s.expires_at > now()
  returning s.provider, s.user_id, s.verifier_ciphertext, s.nonce;
$$;

revoke all on function private.claim_external_oauth_state(text) from public, anon, authenticated;
grant execute on function private.claim_external_oauth_state(text) to service_role;

create or replace function private.cleanup_external_oauth_states()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare removed integer;
begin
  delete from private.external_oauth_states where expires_at <= now();
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function private.cleanup_external_oauth_states() from public, anon, authenticated;
grant execute on function private.cleanup_external_oauth_states() to service_role;
