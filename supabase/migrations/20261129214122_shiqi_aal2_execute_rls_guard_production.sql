begin;
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname like 'aal2_impl__%'
  loop
    execute format(
      'revoke execute on function %s from public, anon, authenticated',
      f.signature
    );
    execute format(
      'grant execute on function %s to service_role',
      f.signature
    );
  end loop;
end
$$;
alter policy channels_select_member
  on public.channels
  using (public.is_server_member(server_id) or private.is_dm_member(id));
alter policy server_members_select_member
  on public.server_members
  using (public.is_server_member(server_id));
alter policy servers_select_member
  on public.servers
  using (public.is_server_member(id));
commit;
