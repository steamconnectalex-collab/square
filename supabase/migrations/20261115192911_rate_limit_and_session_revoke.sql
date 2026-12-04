create table public.rate_hits (
  key text not null,
  at timestamptz not null default now()
);
create index rate_hits_key_at_idx on public.rate_hits (key, at desc);
alter table public.rate_hits enable row level security;
revoke all on public.rate_hits from anon, authenticated;

-- Janela deslizante simples: devolve false quando o limite da janela já foi atingido.
create or replace function public.rate_check(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from public.rate_hits
  where key = p_key and at < now() - make_interval(secs => p_window_seconds);

  if random() < 0.02 then
    delete from public.rate_hits where at < now() - interval '1 day';
  end if;

  select count(*) into n from public.rate_hits where key = p_key;
  if n >= p_limit then
    return false;
  end if;

  insert into public.rate_hits (key) values (p_key);
  return true;
end;
$$;

-- Encerra todas as sessões de um usuário (usado depois de redefinir a senha).
create or replace function public.revoke_user_sessions(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.sessions where user_id = p_user;
$$;

revoke execute on function public.rate_check(text, integer, integer) from public, anon, authenticated;
revoke execute on function public.revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.rate_check(text, integer, integer) to service_role;
grant execute on function public.revoke_user_sessions(uuid) to service_role;
