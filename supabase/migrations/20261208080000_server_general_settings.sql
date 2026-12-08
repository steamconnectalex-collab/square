-- General server settings: owner-managed identity, visibility and safe deletion.
alter table public.servers
  add column if not exists description text not null default '',
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'servers_description_length'
      and conrelid = 'public.servers'::regclass
  ) then
    alter table public.servers
      add constraint servers_description_length
      check (char_length(description) <= 500);
  end if;
end $$;

create or replace function public.update_server_settings(
  p_server uuid,
  p_name text,
  p_description text,
  p_is_public boolean
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  nm text := btrim(coalesce(p_name, ''));
  descr text := btrim(coalesce(p_description, ''));
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();

  if char_length(nm) < 2 or char_length(nm) > 40 then
    raise exception 'invalid_server_name';
  end if;
  if char_length(descr) > 500 then
    raise exception 'description_too_long';
  end if;
  if p_is_public is null then
    raise exception 'invalid_visibility';
  end if;

  update public.servers
     set name = nm,
         description = descr,
         is_public = p_is_public,
         updated_at = now()
   where id = p_server
     and owner_id = uid;

  if not found then raise exception 'not_owner'; end if;
end;
$$;

-- Keep the existing visibility RPC, but apply the same MFA and ownership checks.
create or replace function public.set_server_public(p_server uuid, p_public boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();
  if p_public is null then raise exception 'invalid_visibility'; end if;

  update public.servers
     set is_public = p_public,
         updated_at = now()
   where id = p_server
     and owner_id = uid;

  if not found then raise exception 'not_owner'; end if;
end;
$$;

create or replace function public.delete_server(
  p_server uuid,
  p_confirm_name text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  current_name text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform private.assert_aal2();

  select s.name into current_name
    from public.servers s
   where s.id = p_server
     and s.owner_id = uid
   for update;

  if not found then raise exception 'not_owner'; end if;
  if coalesce(p_confirm_name, '') <> current_name then
    raise exception 'server_name_confirmation_mismatch';
  end if;

  delete from public.servers
   where id = p_server
     and owner_id = uid;
end;
$$;

revoke all on function public.update_server_settings(uuid, text, text, boolean) from public, anon;
revoke all on function public.set_server_public(uuid, boolean) from public, anon;
revoke all on function public.delete_server(uuid, text) from public, anon;
grant execute on function public.update_server_settings(uuid, text, text, boolean) to authenticated;
grant execute on function public.set_server_public(uuid, boolean) to authenticated;
grant execute on function public.delete_server(uuid, text) to authenticated;
