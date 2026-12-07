-- Executado em PostgreSQL descartável pelo workflow de CI.
\set ON_ERROR_STOP on

create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema private;
create schema extensions;
create extension pgcrypto with schema extensions;

create table auth.users (id uuid primary key);
create table public.blocks (blocker uuid not null, blocked uuid not null, primary key (blocker, blocked));
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  birth_date date,
  username text not null,
  display_name text not null,
  deactivated_at timestamptz
);

create function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create function private.assert_aal2()
returns void
language plpgsql
stable
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
end
$$;

\i supabase/migrations/20261207213907_family_center.sql

do $test$
declare
  adult constant uuid := '10000000-0000-4000-8000-000000000001';
  teen constant uuid := '10000000-0000-4000-8000-000000000002';
  adult_two constant uuid := '10000000-0000-4000-8000-000000000003';
  underage constant uuid := '10000000-0000-4000-8000-000000000004';
  code text;
  code_two text;
  link_id uuid;
  link_two uuid;
  n integer;
begin
  insert into auth.users(id) values (adult), (teen), (adult_two), (underage);
  insert into public.profiles(id, birth_date, username, display_name) values
    (adult, '1980-01-01', 'adult', 'Adult'),
    (teen, '2011-01-01', 'teen', 'Teen'),
    (adult_two, '1981-01-01', 'adulttwo', 'Adult Two'),
    (underage, '2014-01-01', 'underage', 'Underage');

  -- Um adulto cria o convite; o adolescente usa e precisa aprovar.
  perform set_config('request.jwt.claim.sub', adult::text, true);
  code := public.family_invite_create();
  if code !~ '^[0-9a-f]{32}$' then raise exception 'invalid_invite_entropy'; end if;
  if exists (select 1 from public.family_invites where code_hash = code) then
    raise exception 'invite_code_stored_in_plaintext';
  end if;

  perform set_config('request.jwt.claim.sub', teen::text, true);
  link_id := public.family_invite_claim(code);
  if not exists (select 1 from public.family_links where id = link_id and status = 'pending') then
    raise exception 'link_not_pending_after_claim';
  end if;

  begin
    perform public.family_invite_claim(code);
    raise exception 'TEST_EXPECTED_SINGLE_USE_DENIAL';
  exception when others then
    if sqlerrm = 'TEST_EXPECTED_SINGLE_USE_DENIAL' then raise; end if;
    if sqlerrm <> 'family_invalid_invite' then raise; end if;
  end;

  -- O responsável não pode aprovar em nome do adolescente.
  perform set_config('request.jwt.claim.sub', adult::text, true);
  begin
    perform public.family_link_respond(link_id, true);
    raise exception 'TEST_EXPECTED_TEEN_APPROVAL';
  exception when others then
    if sqlerrm = 'TEST_EXPECTED_TEEN_APPROVAL' then raise; end if;
    if sqlerrm <> 'family_request_not_found' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub', teen::text, true);
  perform public.family_link_respond(link_id, true);
  if not exists (select 1 from public.family_links where id = link_id and status = 'active') then
    raise exception 'teen_approval_did_not_activate_link';
  end if;

  perform set_config('request.jwt.claim.sub', adult::text, true);
  select count(*) into n from public.family_list()
    where id = link_id and my_role = 'guardian' and other_username = 'teen' and status = 'active';
  if n <> 1 then raise exception 'guardian_list_isolation_failed'; end if;

  perform set_config('request.jwt.claim.sub', teen::text, true);
  select count(*) into n from public.family_list()
    where id = link_id and my_role = 'teen' and other_username = 'adult' and status = 'active';
  if n <> 1 then raise exception 'teen_list_isolation_failed'; end if;

  perform set_config('request.jwt.claim.sub', adult_two::text, true);
  select count(*) into n from public.family_list();
  if n <> 0 then raise exception 'unrelated_account_can_see_family_link'; end if;

  -- Duas contas adultas não podem formar vínculo familiar.
  code_two := public.family_invite_create();
  perform set_config('request.jwt.claim.sub', adult::text, true);
  begin
    perform public.family_invite_claim(code_two);
    raise exception 'TEST_EXPECTED_ADULT_TEEN_ONLY';
  exception when others then
    if sqlerrm = 'TEST_EXPECTED_ADULT_TEEN_ONLY' then raise; end if;
    if sqlerrm <> 'family_requires_adult_and_teen' then raise; end if;
  end;

  -- Contas abaixo de 13 anos não podem criar convites.
  perform set_config('request.jwt.claim.sub', underage::text, true);
  begin
    perform public.family_invite_create();
    raise exception 'TEST_EXPECTED_MINIMUM_AGE';
  exception when others then
    if sqlerrm = 'TEST_EXPECTED_MINIMUM_AGE' then raise; end if;
    if sqlerrm <> 'family_minimum_age' then raise; end if;
  end;

  -- Qualquer participante pode encerrar o vínculo.
  perform set_config('request.jwt.claim.sub', teen::text, true);
  perform public.family_link_revoke(link_id);
  if exists (select 1 from public.family_links where id = link_id and status = 'active') then
    raise exception 'teen_could_not_revoke_link';
  end if;

  -- A permissão de tabela não é concedida diretamente aos usuários.
  if has_table_privilege('authenticated', 'public.family_links', 'select') then
    raise exception 'authenticated_has_direct_family_table_access';
  end if;
  if has_table_privilege('anon', 'public.family_invites', 'select') then
    raise exception 'anon_has_direct_family_invite_access';
  end if;

  -- Uma conta bloqueada não pode formar vínculo familiar.
  perform set_config('request.jwt.claim.sub', teen::text, true);
  code_two := public.family_invite_create();
  insert into public.blocks(blocker, blocked) values (teen, adult_two);
  perform set_config('request.jwt.claim.sub', adult_two::text, true);
  begin
    perform public.family_invite_claim(code_two);
    raise exception 'TEST_EXPECTED_BLOCKED_LINK';
  exception when others then
    if sqlerrm = 'TEST_EXPECTED_BLOCKED_LINK' then raise; end if;
    if sqlerrm <> 'family_blocked' then raise; end if;
  end;
  delete from public.blocks where blocker = teen and blocked = adult_two;
  link_two := public.family_invite_claim(code_two);
  perform set_config('request.jwt.claim.sub', teen::text, true);
  perform public.family_link_respond(link_two, true);
  if not exists (select 1 from public.family_links where id = link_two and status = 'active') then
    raise exception 'teen_initiated_link_flow_failed';
  end if;

  -- Um bloqueio posterior encerra o vínculo ativo automaticamente.
  insert into public.blocks(blocker, blocked) values (adult_two, teen);
  if not exists (select 1 from public.family_links where id = link_two and status = 'revoked') then
    raise exception 'block_did_not_revoke_family_link';
  end if;
end
$test$;

select 'Family Center database integration: OK' as result;
