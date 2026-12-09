-- Bind each OAuth transaction to the exact authorized Shiqi origin that initiated it.
alter table public.external_oauth_states
  add column if not exists return_origin text not null default 'https://shiqi.com.br';

drop function if exists public.claim_external_oauth_state(text);

create function public.claim_external_oauth_state(p_state_hash text)
returns table(provider text, user_id uuid, verifier_ciphertext text, return_origin text)
language sql
security definer
set search_path = ''
as $$
  delete from public.external_oauth_states s
   where s.state_hash = p_state_hash
     and s.expires_at > now()
  returning s.provider, s.user_id, s.verifier_ciphertext, s.return_origin;
$$;

revoke all on function public.claim_external_oauth_state(text) from public, anon, authenticated;
grant execute on function public.claim_external_oauth_state(text) to service_role;
