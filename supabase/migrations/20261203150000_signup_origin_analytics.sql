-- Origem agregada de cadastros: país/região declarados opcionalmente no cadastro.
-- Não armazena IP, coordenadas precisas nem identificadores de usuário no rollup.
alter table public.profiles
  add column if not exists signup_country text,
  add column if not exists signup_region text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_signup_country_format') then
    alter table public.profiles add constraint profiles_signup_country_format
      check (signup_country is null or signup_country ~ '^[A-Z]{2}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_signup_region_length') then
    alter table public.profiles add constraint profiles_signup_region_length
      check (signup_region is null or char_length(signup_region) <= 80);
  end if;
end $$;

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

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.sync_signup_origin_rollup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE')
     and old.signup_country is not null then
    if tg_op = 'DELETE'
       or old.signup_country is distinct from new.signup_country
       or coalesce(old.signup_region, '') is distinct from coalesce(new.signup_region, '') then
      update public.signup_origin_rollups
         set signup_count = signup_count - 1, updated_at = now()
       where country_code = old.signup_country
         and region_name = coalesce(old.signup_region, '')
         and signup_count > 0;
      delete from public.signup_origin_rollups
       where country_code = old.signup_country
         and region_name = coalesce(old.signup_region, '')
         and signup_count = 0;
    end if;
  end if;

  if tg_op in ('INSERT', 'UPDATE')
     and new.signup_country is not null then
    if tg_op = 'INSERT'
       or old.signup_country is distinct from new.signup_country
       or coalesce(old.signup_region, '') is distinct from coalesce(new.signup_region, '') then
      insert into public.signup_origin_rollups(country_code, region_name, signup_count, updated_at)
      values (new.signup_country, coalesce(new.signup_region, ''), 1, now())
      on conflict (country_code, region_name)
      do update set signup_count = public.signup_origin_rollups.signup_count + 1,
                    updated_at = now();
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function private.sync_signup_origin_rollup() from public, anon, authenticated;

drop trigger if exists profiles_sync_signup_origin_rollup on public.profiles;
create trigger profiles_sync_signup_origin_rollup
after insert or update of signup_country, signup_region or delete
on public.profiles
for each row execute function private.sync_signup_origin_rollup();
