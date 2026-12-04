-- Revoga apenas o item concedido pelo pedido específico em caso de reembolso/chargeback.
-- Compras/recompensas independentes do mesmo item não são afetadas.
create or replace function public.revoke_shop_item(
  p_user_id uuid,
  p_item_id text,
  p_source_ref text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'service_role_required' using errcode = '42501';
  end if;
  if p_user_id is null or p_item_id is null or p_source_ref is null then
    raise exception 'invalid_shop_item' using errcode = '22023';
  end if;

  delete from public.shop_user_inventory
   where user_id = p_user_id
     and item_id = p_item_id
     and source = 'purchase'
     and source_ref = p_source_ref;

  return true;
end;
$$;

revoke all on function public.revoke_shop_item(uuid, text, text) from public, anon, authenticated;
grant execute on function public.revoke_shop_item(uuid, text, text) to service_role;
