-- Inventário permanente e equipamento de itens da Loja Shiqi.
-- Compras/recompensas só concedem propriedade por backend confiável (service_role).
-- Usuários podem consultar e equipar apenas itens que já pertencem à própria conta.

create table if not exists public.shop_user_inventory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null check (length(item_id) between 1 and 100),
  item_type text not null check (item_type in ('decor', 'plate', 'effect', 'frame', 'pack', 'badge', 'credit')),
  source text not null default 'purchase' check (source in ('purchase', 'reward', 'admin', 'migration')),
  source_ref text,
  acquired_at timestamptz not null default now(),
  constraint shop_user_inventory_user_item_unique unique (user_id, item_id)
);

create index if not exists shop_user_inventory_user_type_idx
  on public.shop_user_inventory (user_id, item_type, acquired_at desc);

create unique index if not exists shop_user_inventory_source_ref_unique
  on public.shop_user_inventory (user_id, source, source_ref, item_id)
  where source_ref is not null;

create table if not exists public.shop_profile_equipment (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_type text not null check (item_type in ('decor', 'plate', 'effect', 'frame')),
  item_id text not null,
  equipped_at timestamptz not null default now(),
  primary key (user_id, item_type),
  constraint shop_profile_equipment_owned_item_fk
    foreign key (user_id, item_id)
    references public.shop_user_inventory (user_id, item_id)
    on delete cascade
);

alter table public.shop_user_inventory enable row level security;
alter table public.shop_profile_equipment enable row level security;

drop policy if exists shop_inventory_read_own on public.shop_user_inventory;
create policy shop_inventory_read_own on public.shop_user_inventory
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists shop_equipment_read_own on public.shop_profile_equipment;
create policy shop_equipment_read_own on public.shop_profile_equipment
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.shop_user_inventory from anon, authenticated;
revoke all on public.shop_profile_equipment from anon, authenticated;
grant select on public.shop_user_inventory to authenticated;
grant select on public.shop_profile_equipment to authenticated;

create or replace function public.get_my_shop_inventory()
returns table (
  item_id text,
  item_type text,
  acquired_at timestamptz,
  equipped boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.item_id, i.item_type, i.acquired_at,
         (e.item_id is not null) as equipped
    from public.shop_user_inventory i
    left join public.shop_profile_equipment e
      on e.user_id = i.user_id and e.item_id = i.item_id
   where i.user_id = (select auth.uid())
   order by i.acquired_at desc, i.item_id;
$$;

create or replace function public.equip_shop_item(p_item_id text, p_item_type text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_owned_type text;
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_item_type not in ('decor', 'plate', 'effect', 'frame') then
    raise exception 'invalid_equipment_type' using errcode = '22023';
  end if;

  select i.item_type into v_owned_type
    from public.shop_user_inventory i
   where i.user_id = v_user_id and i.item_id = p_item_id;

  if v_owned_type is null then
    raise exception 'shop_item_not_owned' using errcode = '42501';
  end if;
  if v_owned_type <> p_item_type then
    raise exception 'shop_item_type_mismatch' using errcode = '22023';
  end if;

  insert into public.shop_profile_equipment (user_id, item_type, item_id, equipped_at)
  values (v_user_id, p_item_type, p_item_id, now())
  on conflict (user_id, item_type)
  do update set item_id = excluded.item_id, equipped_at = excluded.equipped_at;

  return true;
end;
$$;

create or replace function public.unequip_shop_item(p_item_type text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_item_type not in ('decor', 'plate', 'effect', 'frame') then
    raise exception 'invalid_equipment_type' using errcode = '22023';
  end if;
  delete from public.shop_profile_equipment
   where user_id = v_user_id and item_type = p_item_type;
  return true;
end;
$$;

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

  insert into public.shop_user_inventory (user_id, item_id, item_type, source, source_ref)
  values (p_user_id, p_item_id, p_item_type, p_source, p_source_ref)
  on conflict (user_id, item_id) do nothing;

  return true;
end;
$$;

revoke all on function public.get_my_shop_inventory() from public, anon;
revoke all on function public.equip_shop_item(text, text) from public, anon;
revoke all on function public.unequip_shop_item(text) from public, anon;
revoke all on function public.grant_shop_item(uuid, text, text, text, text) from public, anon, authenticated;

grant execute on function public.get_my_shop_inventory() to authenticated;
grant execute on function public.equip_shop_item(text, text) to authenticated;
grant execute on function public.unequip_shop_item(text) to authenticated;
grant execute on function public.grant_shop_item(uuid, text, text, text, text) to service_role;
