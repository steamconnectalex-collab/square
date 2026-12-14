-- Limites por plano (gratuito, Turbo Basic, Turbo).
-- Fonte única no banco. Quem lê o próprio limite chama my_entitlements();
-- ninguém lê nem altera a tabela diretamente.
--
-- Status: PENDENTE. Fica fora de supabase/migrations/ de propósito: não é
-- aplicado por nenhum processo automático. Antes de aplicar:
--   1. o serviço Rust e o bucket 'attachments' precisam aceitar o novo limite
--      (hoje ambos travam em 15 MB);
--   2. o projeto Supabase precisa de plano que aceite o tamanho (no Free o limite
--      global é 50 MB; 100 MB e 1 GB exigem o plano Pro);
--   3. testar em banco local descartável (tests/plan-entitlements-db.test.sql);
--   4. aprovação explícita da pessoa responsável.

create table if not exists public.plan_entitlements (
  plan text primary key check (plan in ('free', 'turbo_basic', 'turbo')),
  upload_max_bytes bigint not null check (upload_max_bytes > 0),
  updated_at timestamptz not null default now()
);

alter table public.plan_entitlements enable row level security;
revoke all on public.plan_entitlements from public, anon, authenticated;

-- Valores definidos pela pessoa responsável (2026-12-14), por arquivo, de qualquer tipo:
--   gratuito 25 MB, Turbo Basic 100 MB, Turbo 500 MB (início; 1 GB depois, quando
--   o plano de armazenamento permitir).
insert into public.plan_entitlements (plan, upload_max_bytes) values
  ('free',        25 * 1024 * 1024),
  ('turbo_basic', 100 * 1024 * 1024),
  ('turbo',       500 * 1024 * 1024)  -- 500 MB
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
