-- Evita marcar como entregue um item já adquirido durante um checkout pendente.
-- Em conflito, a Edge Function solicita reembolso integral usando a chave do pedido.
alter table public.shop_orders
  add column if not exists provider_refund_id text;

create or replace function public.grant_shop_item(
  p_user_id uuid,
  p_item_id text,
  p_item_type text,
  p_source text default 'purchase',
  p_source_ref text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source text;
  v_source_ref text;
  v_inserted integer;
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'service_role_required' using errcode = '42501';
  end if;
  if p_user_id is null or p_item_id is null or length(p_item_id) not between 1 and 100 then
    raise exception 'invalid_shop_item' using errcode = '22023';
  end if;
  if p_item_type not in ('decor', 'plate', 'effect', 'frame', 'pack', 'badge', 'credit') then
    raise exception 'invalid_shop_item_type' using errcode = '22023';
  end if;
  if p_source not in ('purchase', 'reward', 'admin', 'migration') then
    raise exception 'invalid_shop_item_source' using errcode = '22023';
  end if;
  if p_source = 'purchase' and p_source_ref is null then
    raise exception 'purchase_source_ref_required' using errcode = '22023';
  end if;

  select i.source, i.source_ref
    into v_source, v_source_ref
    from public.shop_user_inventory i
   where i.user_id = p_user_id and i.item_id = p_item_id
   for update;

  if found then
    return v_source = 'purchase' and v_source_ref is not distinct from p_source_ref;
  end if;

  insert into public.shop_user_inventory (user_id, item_id, item_type, source, source_ref)
  values (p_user_id, p_item_id, p_item_type, p_source, p_source_ref)
  on conflict (user_id, item_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 1 then
    return true;
  end if;

  -- Outra concessão pode ter vencido a corrida entre o SELECT e o INSERT.
  select i.source, i.source_ref
    into v_source, v_source_ref
    from public.shop_user_inventory i
   where i.user_id = p_user_id and i.item_id = p_item_id;

  return found and v_source = 'purchase' and v_source_ref is not distinct from p_source_ref;
end;
$$;

revoke all on function public.grant_shop_item(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.grant_shop_item(uuid, text, text, text, text) to service_role;
