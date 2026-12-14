-- Teste isolado (PostgreSQL local descartável) dos limites por plano.
-- Recria apenas o esqueleto do Supabase necessário: roles, auth.uid() e
-- a tabela profiles com as mesmas permissões por coluna da produção.

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
end $$;

create schema if not exists auth;
create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create table public.profiles (
  id uuid primary key,
  display_name text,
  birth_date date,
  plan text not null default 'free'
);
insert into public.profiles (id, display_name, birth_date, plan) values
  ('11111111-1111-4111-8111-111111111111', 'Gratuito',  '2000-01-01', 'free'),
  ('22222222-2222-4222-8222-222222222222', 'Basico',    '2000-01-01', 'turbo_basic'),
  ('33333333-3333-4333-8333-333333333333', 'Turbo',     '2000-01-01', 'turbo'),
  ('44444444-4444-4444-8444-444444444444', 'Desconhecido', '2000-01-01', 'plano_antigo');

revoke all on public.profiles from anon, authenticated;
grant select (id, display_name) on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

\ir ../supabase/pendentes/20261214120000_plan_entitlements.sql

-- 1. Limites corretos por plano
do $test$
declare r jsonb;
begin
  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
  set role authenticated;
  select public.my_entitlements() into r;
  reset role;
  if (r->>'plan') <> 'free' or (r->>'upload_max_bytes')::bigint <> 26214400 then
    raise exception 'gratuito deve ter 25 MB, recebeu %', r;
  end if;

  perform set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
  set role authenticated;
  select public.my_entitlements() into r;
  reset role;
  if (r->>'plan') <> 'turbo_basic' or (r->>'upload_max_bytes')::bigint <> 104857600 then
    raise exception 'Turbo Basic deve ter 100 MB, recebeu %', r;
  end if;

  perform set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false);
  set role authenticated;
  select public.my_entitlements() into r;
  reset role;
  if (r->>'plan') <> 'turbo' or (r->>'upload_max_bytes')::bigint <> 524288000 then
    raise exception 'Turbo deve ter 500 MB, recebeu %', r;
  end if;
end
$test$;

-- 2. Plano desconhecido cai para gratuito (nunca libera mais que o gratuito)
do $test$
declare r jsonb;
begin
  perform set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', false);
  set role authenticated;
  select public.my_entitlements() into r;
  reset role;
  if (r->>'plan') <> 'free' then
    raise exception 'plano desconhecido deve virar free, recebeu %', r;
  end if;
end
$test$;

-- 3. Visitante anônimo não executa a função
do $test$
begin
  set role anon;
  begin
    perform public.my_entitlements();
    reset role;
    raise exception 'anon não pode executar my_entitlements';
  exception when insufficient_privilege then
    reset role;
  end;
end
$test$;

-- 4. Usuário não consegue trocar o próprio plano
do $test$
begin
  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
  set role authenticated;
  begin
    update public.profiles set plan = 'turbo' where id = '11111111-1111-4111-8111-111111111111';
    reset role;
    raise exception 'usuário não pode alterar plan';
  exception when insufficient_privilege then
    reset role;
  end;
end
$test$;

-- 5. Usuário não lê a coluna plan de perfis (nem dos outros)
do $test$
begin
  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
  set role authenticated;
  begin
    perform plan from public.profiles where id = '33333333-3333-4333-8333-333333333333';
    reset role;
    raise exception 'usuário não pode ler a coluna plan';
  exception when insufficient_privilege then
    reset role;
  end;
end
$test$;

-- 6. Tabela de limites não é lida diretamente
do $test$
begin
  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
  set role authenticated;
  begin
    perform 1 from public.plan_entitlements;
    reset role;
    raise exception 'authenticated não pode ler plan_entitlements';
  exception when insufficient_privilege then
    reset role;
  end;
end
$test$;

select 'plan-entitlements: todos os testes passaram' as resultado;
