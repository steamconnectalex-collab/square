-- One-time, user-bound confirmation for OAuth callbacks.
-- The unauthenticated provider callback stages credentials; only the same
-- authenticated Shiqi user may redeem the ticket and create the connection.

create table if not exists public.external_oauth_pending (
  ticket_hash text primary key,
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
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at > created_at)
);

create index if not exists external_oauth_pending_expiry_idx
  on public.external_oauth_pending (expires_at);

alter table public.external_oauth_pending enable row level security;
revoke all on public.external_oauth_pending from public, anon, authenticated;
grant all on public.external_oauth_pending to service_role;

create or replace function public.claim_external_oauth_pending(
  p_ticket_hash text,
  p_user_id uuid
)
returns table(
  provider text,
  provider_user_id text,
  display_name text,
  avatar_url text,
  profile_url text,
  scopes text[],
  access_token_ciphertext text,
  refresh_token_ciphertext text,
  token_expires_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  delete from public.external_oauth_pending p
   where p.ticket_hash = p_ticket_hash
     and p.user_id = p_user_id
     and p.expires_at > now()
  returning p.provider, p.provider_user_id, p.display_name, p.avatar_url,
    p.profile_url, p.scopes, p.access_token_ciphertext,
    p.refresh_token_ciphertext, p.token_expires_at;
$$;

revoke all on function public.claim_external_oauth_pending(text, uuid) from public, anon, authenticated;
grant execute on function public.claim_external_oauth_pending(text, uuid) to service_role;
