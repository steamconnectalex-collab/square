alter table public.qr_sessions add column requester_ua text;

-- Confere o código numa operação só, com a linha travada: sem corrida entre tentativas paralelas.
create or replace function public.verify_email_code(
  p_email text,
  p_purpose text,
  p_hash text,
  p_max_attempts integer default 5
)
returns table (status text, attempts_left integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.email_codes%rowtype;
begin
  select * into r
  from public.email_codes
  where email = p_email
    and purpose = p_purpose
    and consumed_at is null
  order by created_at desc
  limit 1
  for update;

  if not found or r.expires_at < now() then
    return query select 'expired'::text, 0;
    return;
  end if;

  if r.attempts >= p_max_attempts then
    return query select 'locked'::text, 0;
    return;
  end if;

  if r.code_hash = p_hash then
    update public.email_codes set consumed_at = now() where id = r.id;
    return query select 'ok'::text, p_max_attempts - r.attempts;
    return;
  end if;

  update public.email_codes set attempts = attempts + 1 where id = r.id;
  return query select 'wrong'::text, greatest(p_max_attempts - r.attempts - 1, 0);
end;
$$;

revoke execute on function public.verify_email_code(text, text, text, integer) from public, anon, authenticated;
grant execute on function public.verify_email_code(text, text, text, integer) to service_role;
