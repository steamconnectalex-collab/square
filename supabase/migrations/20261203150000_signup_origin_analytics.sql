-- Origem agregada de cadastros: país/região declarados opcionalmente pelo usuário.
-- IP e coordenadas precisas não são coletados. A identificação existe apenas na fila
-- temporária de cadastros ainda não verificados e é apagada ao consolidar o agregado.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.signup_origin_pending (
  user_id uuid primary key references auth.users(id) on delete cascade,
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  region_name text not null default '' check (char_length(region_name) <= 80),
  created_at timestamptz not null default now()
);
revoke all on table private.signup_origin_pending from public, anon, authenticated, service_role;
create index if not exists signup_origin_pending_created_at_idx on private.signup_origin_pending(created_at);

create table if not exists public.signup_origin_rollups (
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  region_name text not null default '',
  signup_count bigint not null default 0 check (signup_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (country_code, region_name)
);
alter table public.signup_origin_rollups enable row level security;
revoke all on table public.signup_origin_rollups from public, anon, authenticated;
grant select on table public.signup_origin_rollups to service_role;

create or replace function public.stage_signup_origin(
  p_user_id uuid,
  p_country_code text,
  p_region_name text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.signup_origin_pending where created_at < now() - interval '7 days';
  if p_country_code is null or p_country_code = '' then
    delete from private.signup_origin_pending where user_id = p_user_id;
    return;
  end if;
  if p_country_code !~ '^[A-Z]{2}$' or char_length(coalesce(p_region_name, '')) > 80 then
    raise exception 'invalid signup origin';
  end if;
  insert into private.signup_origin_pending(user_id, country_code, region_name)
  values (p_user_id, p_country_code, coalesce(p_region_name, ''))
  on conflict (user_id) do update
    set country_code = excluded.country_code,
        region_name = excluded.region_name,
        created_at = now();
end;
$$;

create or replace function public.finalize_signup_origin(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pending private.signup_origin_pending%rowtype;
begin
  select * into pending
    from private.signup_origin_pending
   where user_id = p_user_id
   for update;
  if not found then return; end if;

  insert into public.signup_origin_rollups(country_code, region_name, signup_count, updated_at)
  values (pending.country_code, pending.region_name, 1, now())
  on conflict (country_code, region_name)
  do update set signup_count = public.signup_origin_rollups.signup_count + 1,
                updated_at = now();

  delete from private.signup_origin_pending where user_id = p_user_id;
end;
$$;

revoke all on function public.stage_signup_origin(uuid, text, text) from public, anon, authenticated;
revoke all on function public.finalize_signup_origin(uuid) from public, anon, authenticated;
grant execute on function public.stage_signup_origin(uuid, text, text) to service_role;
grant execute on function public.finalize_signup_origin(uuid) to service_role;
