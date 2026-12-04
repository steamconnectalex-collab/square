-- Square. — servidores e canais (etapa 1 do chat com dados reais)

create table public.servers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 40),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index servers_owner_idx on public.servers (owner_id);

create table public.server_members (
  server_id uuid not null references public.servers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (server_id, user_id)
);
create index server_members_user_idx on public.server_members (user_id);

create table public.channels (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  kind text not null check (kind in ('text', 'voice')),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index channels_server_idx on public.channels (server_id, position);

alter table public.servers enable row level security;
alter table public.server_members enable row level security;
alter table public.channels enable row level security;

-- quem é membro de um servidor (security definer evita recursão nas políticas)
create or replace function public.is_server_member(p_server uuid)
returns boolean
language sql stable security definer set search_path to ''
as $$
  select exists (
    select 1 from public.server_members m
    where m.server_id = p_server and m.user_id = (select auth.uid())
  )
$$;
revoke all on function public.is_server_member(uuid) from public, anon;
grant execute on function public.is_server_member(uuid) to authenticated, service_role;

create policy servers_select_member on public.servers for select to authenticated
  using (public.is_server_member(id));
create policy server_members_select_member on public.server_members for select to authenticated
  using (public.is_server_member(server_id));
create policy channels_select_member on public.channels for select to authenticated
  using (public.is_server_member(server_id));

revoke all on public.servers, public.server_members, public.channels from anon, authenticated;
grant select on public.servers, public.server_members, public.channels to authenticated;
grant all on public.servers, public.server_members, public.channels to service_role;

-- criar servidor: único caminho de escrita para o navegador
create or replace function public.create_server(p_name text)
returns uuid
language plpgsql security definer set search_path to ''
as $$
declare
  uid uuid := (select auth.uid());
  nm text := btrim(coalesce(p_name, ''));
  sid uuid;
  n integer;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if char_length(nm) < 2 or char_length(nm) > 40 then raise exception 'invalid_name'; end if;
  select count(*) into n from public.servers where owner_id = uid;
  if n >= 10 then raise exception 'too_many_servers'; end if;
  insert into public.servers (name, owner_id) values (nm, uid) returning id into sid;
  insert into public.server_members (server_id, user_id, role) values (sid, uid, 'owner');
  insert into public.channels (server_id, name, kind, position)
    values (sid, 'Geral', 'text', 0), (sid, 'Sala principal', 'voice', 1);
  return sid;
end;
$$;
revoke all on function public.create_server(text) from public, anon;
grant execute on function public.create_server(text) to authenticated, service_role;
