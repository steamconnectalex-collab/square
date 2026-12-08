-- Server categories and basic server settings, owner-controlled through RPCs.
create table if not exists public.server_categories (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  unique (server_id, name)
);

alter table public.channels
  add column if not exists category_id uuid references public.server_categories(id) on delete set null;

create index if not exists server_categories_server_idx
  on public.server_categories(server_id, position);
create index if not exists channels_category_idx on public.channels(category_id);

alter table public.server_categories enable row level security;
create policy server_categories_select_member on public.server_categories
  for select to authenticated using (public.is_server_member(server_id));
revoke all on public.server_categories from anon, authenticated;
grant select on public.server_categories to authenticated;
grant all on public.server_categories to service_role;

create or replace function public.create_server_category(p_server uuid, p_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  nm text := btrim(coalesce(p_name, ''));
  cid uuid;
  pos integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if char_length(nm) < 1 or char_length(nm) > 30 then raise exception 'invalid_name'; end if;
  if not exists (select 1 from public.servers where id = p_server and owner_id = uid) then
    raise exception 'not_owner';
  end if;
  select coalesce(max(position), -1) + 1 into pos
    from public.server_categories where server_id = p_server;
  insert into public.server_categories(server_id, name, position)
    values (p_server, nm, pos) returning id into cid;
  return cid;
end;
$$;

create or replace function public.update_server_name(p_server uuid, p_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  nm text := btrim(coalesce(p_name, ''));
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if char_length(nm) < 2 or char_length(nm) > 40 then raise exception 'invalid_name'; end if;
  update public.servers set name = nm where id = p_server and owner_id = uid;
  if not found then raise exception 'not_owner'; end if;
end;
$$;

create or replace function public.create_channel(
  p_server uuid, p_name text, p_kind text, p_category uuid
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  cid uuid;
begin
  if p_category is not null and not exists (
    select 1 from public.server_categories
    where id = p_category and server_id = p_server
  ) then raise exception 'invalid_category'; end if;
  cid := public.create_channel(p_server, p_name, p_kind);
  update public.channels set category_id = p_category where id = cid;
  return cid;
end;
$$;

revoke all on function public.create_server_category(uuid, text),
  public.update_server_name(uuid, text),
  public.create_channel(uuid, text, text, uuid) from public, anon;
grant execute on function public.create_server_category(uuid, text),
  public.update_server_name(uuid, text),
  public.create_channel(uuid, text, text, uuid) to authenticated;
