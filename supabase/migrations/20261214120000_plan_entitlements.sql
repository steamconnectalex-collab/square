-- Limites por plano (gratuito, Turbo Basic, Turbo).
-- Fonte única no banco. Quem lê o próprio limite chama my_entitlements();
-- ninguém lê nem altera a tabela diretamente.
--
-- Status: RASCUNHO. Não aplicado em nenhum banco. Antes de aplicar:
--   1. confirmar os valores de upload (ver tabela abaixo);
--   2. testar em banco local descartável (tests/plan-entitlements-db.test.sql);
--   3. aprovação explícita da pessoa responsável.

create table if not exists public.plan_entitlements (
  plan text primary key check (plan in ('free', 'turbo_basic', 'turbo')),
  upload_max_bytes bigint not null check (upload_max_bytes > 0),
  updated_at timestamptz not null default now()
);

alter table public.plan_entitlements enable row level security;
revoke all on public.plan_entitlements from public, anon, authenticated;

-- Valores: gratuito = limite atual (15 MB). Turbo Basic e Turbo = textos da loja
-- (50 MB e 1 GB). O limite de 1 GB ainda precisa de decisão: o bucket de anexos
-- e o plano do Supabase precisam aceitar esse tamanho por arquivo.
insert into public.plan_entitlements (plan, upload_max_bytes) values
  ('free',        15 * 1024 * 1024),
  ('turbo_basic', 50 * 1024 * 1024),
  ('turbo',       1073741824)  -- 1 GB (1024 x 1024 x 1024 bytes)
on conflict (plan) do nothing;

-- Devolve o limite do usuário logado. Plano desconhecido ou ausente vira 'free'.
create or replace function public.my_entitlements()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'plan', e.plan,
    'upload_max_bytes', e.upload_max_bytes
  )
  from public.plan_entitlements e
  where e.plan = coalesce(
    (
      select p.plan
      from public.profiles p
      where p.id = auth.uid()
        and p.plan in (select x.plan from public.plan_entitlements x)
    ),
    'free'
  );
$$;

revoke all on function public.my_entitlements() from public, anon;
grant execute on function public.my_entitlements() to authenticated;
