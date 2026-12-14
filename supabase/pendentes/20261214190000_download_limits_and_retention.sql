-- PENDENTE: não aplicar sem aprovação. Depende de: Supabase Pro, Rust publicado, bucket atualizado.
-- Regras aprovadas em 2026-12-14:
--  1) Limite de downloads por pessoa, por arquivo, por mês de calendário (fuso de São Paulo).
--     até 1 MB: 30 | até 5 MB: 10 | até 10 MB: 5 | até 25 MB: 5 | acima de 25 MB até 500 MB: 2
--     Vale igual para Free, Turbo Basic e Turbo.
--  2) Mensagens com arquivo expiram 6 meses após o envio (contados do created_at).
--  3) Ao expirar, apaga para todos, mesmo que só uma pessoa tenha visto.
--  4) Apagamento total (servidor ou conversa privada). Mensagens fixadas: regra futura, ainda não implementada.
-- Limpeza: Edge Function attachment-retention (rascunho em supabase/pendentes/attachment-retention/), a ser publicada na ativação.
-- Antes de aplicar: confirmar que private.is_channel_member(uuid) existe (migração 20261117223400).

-- ---------- 1) Contagem de downloads ----------
create table if not exists public.attachment_downloads (
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id bigint not null references public.messages(id) on delete cascade,
  period text not null check (period ~ '^[0-9]{4}-[0-9]{2}$'),
  count integer not null default 0 check (count >= 0),
  primary key (user_id, message_id, period)
);
alter table public.attachment_downloads enable row level security;
revoke all on public.attachment_downloads from anon, authenticated;

create or replace function private.download_limit_for(p_bytes bigint)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_bytes <= 1048576 then 30
    when p_bytes <= 5242880 then 10
    when p_bytes <= 10485760 then 5
    when p_bytes <= 26214400 then 5
    else 2
  end
$$;

create or replace function public.consume_attachment_download(p_message_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  msg record;
  lim integer;
  period text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM');
  new_count integer;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;

  select m.id, m.channel_id, m.attachment_path, m.attachment_size
    into msg
    from public.messages m
   where m.id = p_message_id;
  if not found or msg.attachment_path is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if not private.is_channel_member(msg.channel_id) then raise exception 'forbidden' using errcode = '42501'; end if;

  lim := private.download_limit_for(coalesce(msg.attachment_size, 0));

  -- Atômico: só incrementa se ainda não estourou o limite do mês.
  insert into public.attachment_downloads (user_id, message_id, period, count)
  values (uid, p_message_id, period, 1)
  on conflict (user_id, message_id, period)
  do update set count = public.attachment_downloads.count + 1
    where public.attachment_downloads.count < lim
  returning count into new_count;

  if new_count is null then
    raise exception 'download_limit' using errcode = 'P0001';
  end if;

  return jsonb_build_object('ok', true, 'used', new_count, 'limit', lim, 'period', period);
end;
$$;

revoke all on function public.consume_attachment_download(bigint) from public, anon;
grant execute on function public.consume_attachment_download(bigint) to authenticated;

-- ---------- 2) Expiração de 6 meses ----------
alter table public.messages add column if not exists expires_at timestamptz;

update public.messages set expires_at = created_at + interval '6 months'
 where expires_at is null and attachment_path is not null;

create or replace function private.set_message_expiry()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.attachment_path is not null then
    new.expires_at := coalesce(new.created_at, now()) + interval '6 months';
  end if;
  return new;
end;
$$;

drop trigger if exists messages_set_expiry on public.messages;
create trigger messages_set_expiry before insert or update of attachment_path on public.messages
  for each row execute function private.set_message_expiry();

-- Limpeza em duas etapas, chamada só pela Edge Function attachment-retention (service_role).
-- 1) lista os vencidos; 2) a função remove os arquivos do armazenamento;
-- 3) só então apaga as linhas cujo arquivo foi removido. Assim nenhum arquivo fica órfão sem registro.
create or replace function public.retention_expired_batch(p_limit integer default 200)
returns table (id bigint, attachment_path text)
language sql
security definer
set search_path = ''
as $$
  select m.id, m.attachment_path
    from public.messages m
   where m.attachment_path is not null and m.expires_at <= now()
   order by m.expires_at
   limit least(greatest(p_limit, 1), 500)
$$;

create or replace function public.retention_delete_batch(p_ids bigint[])
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.messages m where m.id = any(p_ids) returning 1
  ) select count(*)::integer from gone
$$;

revoke all on function public.retention_expired_batch(integer) from public, anon, authenticated;
revoke all on function public.retention_delete_batch(bigint[]) from public, anon, authenticated;
grant execute on function public.retention_expired_batch(integer) to service_role;
grant execute on function public.retention_delete_batch(bigint[]) to service_role;
