-- Shiqi: origem agregada dos cadastros, sem armazenar IP ou coordenadas individuais.
create table if not exists public.signup_origin_daily (
  signup_date date not null,
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  signup_count bigint not null default 0 check (signup_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (signup_date, country_code)
);
alter table public.signup_origin_daily enable row level security;
revoke all on public.signup_origin_daily from public, anon, authenticated;
grant all on public.signup_origin_daily to service_role;

create or replace function public.record_signup_origin(p_country text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_country text := upper(coalesce(p_country, ''));
begin
  if v_country !~ '^[A-Z]{2}$' then return; end if;
  insert into public.signup_origin_daily(signup_date, country_code, signup_count, updated_at)
  values (current_date, v_country, 1, now())
  on conflict (signup_date, country_code)
  do update set signup_count = public.signup_origin_daily.signup_count + 1, updated_at = now();
end;
$$;
revoke all on function public.record_signup_origin(text) from public, anon, authenticated;
grant execute on function public.record_signup_origin(text) to service_role;

create or replace function public.admin_signup_origin_summary()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'total', coalesce((select sum(signup_count)::bigint from public.signup_origin_daily), 0),
    'countries', coalesce((
      select jsonb_agg(jsonb_build_object('country', country_code, 'count', total) order by total desc)
      from (
        select country_code, sum(signup_count)::bigint as total
        from public.signup_origin_daily
        group by country_code
        order by total desc
        limit 30
      ) c
    ), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('date', signup_date, 'count', total) order by signup_date)
      from (
        select signup_date, sum(signup_count)::bigint as total
        from public.signup_origin_daily
        where signup_date >= current_date - 29
        group by signup_date
        order by signup_date
      ) d
    ), '[]'::jsonb),
    'updated_at', now()
  );
$$;
revoke all on function public.admin_signup_origin_summary() from public, anon, authenticated;
grant execute on function public.admin_signup_origin_summary() to service_role;
