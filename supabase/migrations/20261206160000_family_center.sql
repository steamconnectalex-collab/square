-- Central da Família: vínculo bilateral entre responsável adulto e adolescente.
-- O código é de uso único, armazenado somente como hash e expira em 20 minutos.
-- Nenhuma mensagem, DM, anexo, presença ou atividade é compartilhada por este vínculo.
begin;

create table public.family_invites (
  id uuid primary key default extensions.gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '20 minutes'),
  consumed_at timestamptz,
  constraint family_invites_expiry check (expires_at > created_at)
);

create index family_invites_creator_created_idx
  on public.family_invites (creator_id, created_at desc);

create table public.family_links (
  id uuid primary key default extensions.gen_random_uuid(),
  guardian_id uuid not null references auth.users(id) on delete cascade,
  teen_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'active', 'declined', 'revoked')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  revoked_at timestamptz,
  constraint family_links_distinct_users check (guardian_id <> teen_id)
);

create unique index family_links_open_pair_uq
  on public.family_links (guardian_id, teen_id)
  where status in ('pending', 'active');
create index family_links_guardian_idx on public.family_links (guardian_id, created_at desc);
create index family_links_teen_idx on public.family_links (teen_id, created_at desc);

-- Bloquear alguém também encerra qualquer vínculo familiar entre as contas.
create or replace function private.revoke_family_links_on_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  update public.family_links
  set status = 'revoked', revoked_at = now()
  where status in ('pending', 'active')
    and (
      (guardian_id = new.blocker and teen_id = new.blocked)
      or (guardian_id = new.blocked and teen_id = new.blocker)
    );
  return new;
end
$function$;

revoke all on function private.revoke_family_links_on_block() from public, anon, authenticated;
grant execute on function private.revoke_family_links_on_block() to authenticated, service_role;
create trigger family_links_revoke_on_block
after insert on public.blocks
for each row execute function private.revoke_family_links_on_block();

alter table public.family_invites enable row level security;
alter table public.family_links enable row level security;
revoke all on public.family_invites, public.family_links from public, anon, authenticated;

create or replace function private.aal2_impl__family_invite_create()
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  me uuid := (select auth.uid());
  birth date;
  code text;
  created_count integer;
begin
  if me is null then raise exception 'not_authenticated'; end if;

  select p.birth_date into birth
  from public.profiles p
  where p.id = me and p.deactivated_at is null;

  if not found or birth is null then raise exception 'family_age_unknown'; end if;
  if birth > (current_date - interval '13 years')::date then
    raise exception 'family_minimum_age';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('shiqi:family:invite:' || me::text, 0)
  );

  select count(*) into created_count
  from public.family_invites i
  where i.creator_id = me and i.created_at > now() - interval '1 hour';

  if created_count >= 5 then raise exception 'family_invite_rate_limited'; end if;

  update public.family_invites
  set consumed_at = now()
  where creator_id = me and consumed_at is null;

  code := encode(extensions.gen_random_bytes(16), 'hex');
  insert into public.family_invites (creator_id, code_hash)
  values (
    me,
    encode(extensions.digest(convert_to(code, 'UTF8'), 'sha256'), 'hex')
  );

  return code;
end
$function$;

create or replace function private.aal2_impl__family_invite_claim(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  me uuid := (select auth.uid());
  invite public.family_invites%rowtype;
  creator_birth date;
  claimant_birth date;
  guardian uuid;
  teen uuid;
  link_id uuid;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_code is null or lower(btrim(p_code)) !~ '^[0-9a-f]{32}$' then
    raise exception 'family_invalid_invite';
  end if;

  select * into invite
  from public.family_invites i
  where i.code_hash = encode(
    extensions.digest(convert_to(lower(btrim(p_code)), 'UTF8'), 'sha256'),
    'hex'
  )
    and i.consumed_at is null
    and i.expires_at > now()
  for update;

  if not found then raise exception 'family_invalid_invite'; end if;
  if invite.creator_id = me then raise exception 'family_cannot_link_self'; end if;
  if exists (
    select 1 from public.blocks b
    where (b.blocker = invite.creator_id and b.blocked = me)
       or (b.blocker = me and b.blocked = invite.creator_id)
  ) then
    raise exception 'family_blocked';
  end if;

  select p.birth_date into creator_birth
  from public.profiles p
  where p.id = invite.creator_id and p.deactivated_at is null;

  select p.birth_date into claimant_birth
  from public.profiles p
  where p.id = me and p.deactivated_at is null;

  if creator_birth is null or claimant_birth is null then
    raise exception 'family_age_unknown';
  end if;
  if creator_birth > (current_date - interval '13 years')::date
     or claimant_birth > (current_date - interval '13 years')::date then
    raise exception 'family_minimum_age';
  end if;

  if creator_birth <= (current_date - interval '18 years')::date
     and claimant_birth > (current_date - interval '18 years')::date then
    guardian := invite.creator_id;
    teen := me;
  elsif claimant_birth <= (current_date - interval '18 years')::date
     and creator_birth > (current_date - interval '18 years')::date then
    guardian := me;
    teen := invite.creator_id;
  else
    raise exception 'family_requires_adult_and_teen';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('shiqi:family:link:' || guardian::text || ':' || teen::text, 0)
  );

  if exists (
    select 1 from public.family_links l
    where l.guardian_id = guardian and l.teen_id = teen
      and l.status in ('pending', 'active')
  ) then
    raise exception 'family_already_linked';
  end if;

  insert into public.family_links (guardian_id, teen_id, status)
  values (guardian, teen, 'pending')
  returning id into link_id;

  update public.family_invites set consumed_at = now() where id = invite.id;
  return link_id;
end
$function$;

create or replace function private.aal2_impl__family_link_respond(p_link uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  me uuid := (select auth.uid());
  changed integer;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_accept is null then raise exception 'family_invalid_response'; end if;

  update public.family_links
  set status = case when p_accept then 'active' else 'declined' end,
      decided_at = now()
  where id = p_link
    and teen_id = me
    and status = 'pending';

  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'family_request_not_found'; end if;
end
$function$;

create or replace function private.aal2_impl__family_link_revoke(p_link uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  me uuid := (select auth.uid());
  changed integer;
begin
  if me is null then raise exception 'not_authenticated'; end if;

  update public.family_links
  set status = 'revoked', revoked_at = now()
  where id = p_link
    and (guardian_id = me or teen_id = me)
    and status in ('pending', 'active');

  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'family_link_not_found'; end if;
end
$function$;

create or replace function private.aal2_impl__family_list()
returns table (
  id uuid,
  other_user_id uuid,
  other_username text,
  other_display_name text,
  my_role text,
  status text,
  created_at timestamptz,
  decided_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    l.id,
    case when l.guardian_id = (select auth.uid()) then l.teen_id else l.guardian_id end,
    p.username,
    p.display_name,
    case when l.guardian_id = (select auth.uid()) then 'guardian' else 'teen' end,
    l.status,
    l.created_at,
    l.decided_at
  from public.family_links l
  join public.profiles p
    on p.id = case when l.guardian_id = (select auth.uid()) then l.teen_id else l.guardian_id end
  where (l.guardian_id = (select auth.uid()) or l.teen_id = (select auth.uid()))
    and l.status in ('pending', 'active')
  order by l.created_at desc
  limit 20
$function$;

create or replace function public.family_invite_create()
returns text
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return private.aal2_impl__family_invite_create();
end
$function$;

create or replace function public.family_invite_claim(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return private.aal2_impl__family_invite_claim($1);
end
$function$;

create or replace function public.family_link_respond(p_link uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  perform private.aal2_impl__family_link_respond($1, $2);
end
$function$;

create or replace function public.family_link_revoke(p_link uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  perform private.aal2_impl__family_link_revoke($1);
end
$function$;

create or replace function public.family_list()
returns table (
  id uuid,
  other_user_id uuid,
  other_username text,
  other_display_name text,
  my_role text,
  status text,
  created_at timestamptz,
  decided_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return query select * from private.aal2_impl__family_list();
end
$function$;

revoke all on function public.family_invite_create() from public, anon;
revoke all on function public.family_invite_claim(text) from public, anon;
revoke all on function public.family_link_respond(uuid, boolean) from public, anon;
revoke all on function public.family_link_revoke(uuid) from public, anon;
revoke all on function public.family_list() from public, anon;
grant execute on function public.family_invite_create() to authenticated;
grant execute on function public.family_invite_claim(text) to authenticated;
grant execute on function public.family_link_respond(uuid, boolean) to authenticated;
grant execute on function public.family_link_revoke(uuid) to authenticated;
grant execute on function public.family_list() to authenticated;

revoke all on function private.aal2_impl__family_invite_create() from public, anon, authenticated;
revoke all on function private.aal2_impl__family_invite_claim(text) from public, anon, authenticated;
revoke all on function private.aal2_impl__family_link_respond(uuid, boolean) from public, anon, authenticated;
revoke all on function private.aal2_impl__family_link_revoke(uuid) from public, anon, authenticated;
revoke all on function private.aal2_impl__family_list() from public, anon, authenticated;
grant execute on function private.aal2_impl__family_invite_create() to service_role;
grant execute on function private.aal2_impl__family_invite_claim(text) to service_role;
grant execute on function private.aal2_impl__family_link_respond(uuid, boolean) to service_role;
grant execute on function private.aal2_impl__family_link_revoke(uuid) to service_role;
grant execute on function private.aal2_impl__family_list() to service_role;

commit;
 then
    raise exception 'family_invalid_invite';
  end if;

  select * into invite
  from public.family_invites i
  where i.code_hash = encode(
    extensions.digest(convert_to(lower(btrim(p_code)), 'UTF8'), 'sha256'),
    'hex'
  )
    and i.consumed_at is null
    and i.expires_at > now()
  for update;

  if not found then raise exception 'family_invalid_invite'; end if;
  if invite.creator_id = me then raise exception 'family_cannot_link_self'; end if;

  select p.birth_date into creator_birth
  from public.profiles p
  where p.id = invite.creator_id and p.deactivated_at is null;

  select p.birth_date into claimant_birth
  from public.profiles p
  where p.id = me and p.deactivated_at is null;

  if creator_birth is null or claimant_birth is null then
    raise exception 'family_age_unknown';
  end if;
  if creator_birth > (current_date - interval '13 years')::date
     or claimant_birth > (current_date - interval '13 years')::date then
    raise exception 'family_minimum_age';
  end if;

  if creator_birth <= (current_date - interval '18 years')::date
     and claimant_birth > (current_date - interval '18 years')::date then
    guardian := invite.creator_id;
    teen := me;
  elsif claimant_birth <= (current_date - interval '18 years')::date
     and creator_birth > (current_date - interval '18 years')::date then
    guardian := me;
    teen := invite.creator_id;
  else
    raise exception 'family_requires_adult_and_teen';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('shiqi:family:link:' || guardian::text || ':' || teen::text, 0)
  );

  if exists (
    select 1 from public.family_links l
    where l.guardian_id = guardian and l.teen_id = teen
      and l.status in ('pending', 'active')
  ) then
    raise exception 'family_already_linked';
  end if;

  insert into public.family_links (guardian_id, teen_id, status)
  values (guardian, teen, 'pending')
  returning id into link_id;

  update public.family_invites set consumed_at = now() where id = invite.id;
  return link_id;
end
$function$;

create or replace function private.aal2_impl__family_link_respond(p_link uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  me uuid := (select auth.uid());
  changed integer;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_accept is null then raise exception 'family_invalid_response'; end if;

  update public.family_links
  set status = case when p_accept then 'active' else 'declined' end,
      decided_at = now()
  where id = p_link
    and teen_id = me
    and status = 'pending';

  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'family_request_not_found'; end if;
end
$function$;

create or replace function private.aal2_impl__family_link_revoke(p_link uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  me uuid := (select auth.uid());
  changed integer;
begin
  if me is null then raise exception 'not_authenticated'; end if;

  update public.family_links
  set status = 'revoked', revoked_at = now()
  where id = p_link
    and (guardian_id = me or teen_id = me)
    and status in ('pending', 'active');

  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'family_link_not_found'; end if;
end
$function$;

create or replace function private.aal2_impl__family_list()
returns table (
  id uuid,
  other_user_id uuid,
  other_username text,
  other_display_name text,
  my_role text,
  status text,
  created_at timestamptz,
  decided_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    l.id,
    case when l.guardian_id = (select auth.uid()) then l.teen_id else l.guardian_id end,
    p.username,
    p.display_name,
    case when l.guardian_id = (select auth.uid()) then 'guardian' else 'teen' end,
    l.status,
    l.created_at,
    l.decided_at
  from public.family_links l
  join public.profiles p
    on p.id = case when l.guardian_id = (select auth.uid()) then l.teen_id else l.guardian_id end
  where (l.guardian_id = (select auth.uid()) or l.teen_id = (select auth.uid()))
    and l.status in ('pending', 'active')
  order by l.created_at desc
  limit 20
$function$;

create or replace function public.family_invite_create()
returns text
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return private.aal2_impl__family_invite_create();
end
$function$;

create or replace function public.family_invite_claim(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return private.aal2_impl__family_invite_claim($1);
end
$function$;

create or replace function public.family_link_respond(p_link uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  perform private.aal2_impl__family_link_respond($1, $2);
end
$function$;

create or replace function public.family_link_revoke(p_link uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  perform private.aal2_impl__family_link_revoke($1);
end
$function$;

create or replace function public.family_list()
returns table (
  id uuid,
  other_user_id uuid,
  other_username text,
  other_display_name text,
  my_role text,
  status text,
  created_at timestamptz,
  decided_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return query select * from private.aal2_impl__family_list();
end
$function$;

revoke all on function public.family_invite_create() from public, anon;
revoke all on function public.family_invite_claim(text) from public, anon;
revoke all on function public.family_link_respond(uuid, boolean) from public, anon;
revoke all on function public.family_link_revoke(uuid) from public, anon;
revoke all on function public.family_list() from public, anon;
grant execute on function public.family_invite_create() to authenticated;
grant execute on function public.family_invite_claim(text) to authenticated;
grant execute on function public.family_link_respond(uuid, boolean) to authenticated;
grant execute on function public.family_link_revoke(uuid) to authenticated;
grant execute on function public.family_list() to authenticated;

revoke all on function private.aal2_impl__family_invite_create() from public, anon, authenticated;
revoke all on function private.aal2_impl__family_invite_claim(text) from public, anon, authenticated;
revoke all on function private.aal2_impl__family_link_respond(uuid, boolean) from public, anon, authenticated;
revoke all on function private.aal2_impl__family_link_revoke(uuid) from public, anon, authenticated;
revoke all on function private.aal2_impl__family_list() from public, anon, authenticated;
grant execute on function private.aal2_impl__family_invite_create() to service_role;
grant execute on function private.aal2_impl__family_invite_claim(text) to service_role;
grant execute on function private.aal2_impl__family_link_respond(uuid, boolean) to service_role;
grant execute on function private.aal2_impl__family_link_revoke(uuid) to service_role;
grant execute on function private.aal2_impl__family_list() to service_role;

commit;
 then
    raise exception 'family_invalid_invite';
  end if;

  select * into invite
  from public.family_invites i
  where i.code_hash = encode(
    extensions.digest(convert_to(lower(btrim(p_code)), 'UTF8'), 'sha256'),
    'hex'
  )
    and i.consumed_at is null
    and i.expires_at > now()
  for update;

  if not found then raise exception 'family_invalid_invite'; end if;
  if invite.creator_id = me then raise exception 'family_cannot_link_self'; end if;
  if exists (
    select 1 from public.blocks b
    where (b.blocker = invite.creator_id and b.blocked = me)
       or (b.blocker = me and b.blocked = invite.creator_id)
  ) then
    raise exception 'family_blocked';
  end if;

  select p.birth_date into creator_birth
  from public.profiles p
  where p.id = invite.creator_id and p.deactivated_at is null;

  select p.birth_date into claimant_birth
  from public.profiles p
  where p.id = me and p.deactivated_at is null;

  if creator_birth is null or claimant_birth is null then
    raise exception 'family_age_unknown';
  end if;
  if creator_birth > (current_date - interval '13 years')::date
     or claimant_birth > (current_date - interval '13 years')::date then
    raise exception 'family_minimum_age';
  end if;

  if creator_birth <= (current_date - interval '18 years')::date
     and claimant_birth > (current_date - interval '18 years')::date then
    guardian := invite.creator_id;
    teen := me;
  elsif claimant_birth <= (current_date - interval '18 years')::date
     and creator_birth > (current_date - interval '18 years')::date then
    guardian := me;
    teen := invite.creator_id;
  else
    raise exception 'family_requires_adult_and_teen';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('shiqi:family:link:' || guardian::text || ':' || teen::text, 0)
  );

  if exists (
    select 1 from public.family_links l
    where l.guardian_id = guardian and l.teen_id = teen
      and l.status in ('pending', 'active')
  ) then
    raise exception 'family_already_linked';
  end if;

  insert into public.family_links (guardian_id, teen_id, status)
  values (guardian, teen, 'pending')
  returning id into link_id;

  update public.family_invites set consumed_at = now() where id = invite.id;
  return link_id;
end
$function$;

create or replace function private.aal2_impl__family_link_respond(p_link uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  me uuid := (select auth.uid());
  changed integer;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_accept is null then raise exception 'family_invalid_response'; end if;

  update public.family_links
  set status = case when p_accept then 'active' else 'declined' end,
      decided_at = now()
  where id = p_link
    and teen_id = me
    and status = 'pending';

  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'family_request_not_found'; end if;
end
$function$;

create or replace function private.aal2_impl__family_link_revoke(p_link uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  me uuid := (select auth.uid());
  changed integer;
begin
  if me is null then raise exception 'not_authenticated'; end if;

  update public.family_links
  set status = 'revoked', revoked_at = now()
  where id = p_link
    and (guardian_id = me or teen_id = me)
    and status in ('pending', 'active');

  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'family_link_not_found'; end if;
end
$function$;

create or replace function private.aal2_impl__family_list()
returns table (
  id uuid,
  other_user_id uuid,
  other_username text,
  other_display_name text,
  my_role text,
  status text,
  created_at timestamptz,
  decided_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    l.id,
    case when l.guardian_id = (select auth.uid()) then l.teen_id else l.guardian_id end,
    p.username,
    p.display_name,
    case when l.guardian_id = (select auth.uid()) then 'guardian' else 'teen' end,
    l.status,
    l.created_at,
    l.decided_at
  from public.family_links l
  join public.profiles p
    on p.id = case when l.guardian_id = (select auth.uid()) then l.teen_id else l.guardian_id end
  where (l.guardian_id = (select auth.uid()) or l.teen_id = (select auth.uid()))
    and l.status in ('pending', 'active')
  order by l.created_at desc
  limit 20
$function$;

create or replace function public.family_invite_create()
returns text
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return private.aal2_impl__family_invite_create();
end
$function$;

create or replace function public.family_invite_claim(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return private.aal2_impl__family_invite_claim($1);
end
$function$;

create or replace function public.family_link_respond(p_link uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  perform private.aal2_impl__family_link_respond($1, $2);
end
$function$;

create or replace function public.family_link_revoke(p_link uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  perform private.aal2_impl__family_link_revoke($1);
end
$function$;

create or replace function public.family_list()
returns table (
  id uuid,
  other_user_id uuid,
  other_username text,
  other_display_name text,
  my_role text,
  status text,
  created_at timestamptz,
  decided_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return query select * from private.aal2_impl__family_list();
end
$function$;

revoke all on function public.family_invite_create() from public, anon;
revoke all on function public.family_invite_claim(text) from public, anon;
revoke all on function public.family_link_respond(uuid, boolean) from public, anon;
revoke all on function public.family_link_revoke(uuid) from public, anon;
revoke all on function public.family_list() from public, anon;
grant execute on function public.family_invite_create() to authenticated;
grant execute on function public.family_invite_claim(text) to authenticated;
grant execute on function public.family_link_respond(uuid, boolean) to authenticated;
grant execute on function public.family_link_revoke(uuid) to authenticated;
grant execute on function public.family_list() to authenticated;

revoke all on function private.aal2_impl__family_invite_create() from public, anon, authenticated;
revoke all on function private.aal2_impl__family_invite_claim(text) from public, anon, authenticated;
revoke all on function private.aal2_impl__family_link_respond(uuid, boolean) from public, anon, authenticated;
revoke all on function private.aal2_impl__family_link_revoke(uuid) from public, anon, authenticated;
revoke all on function private.aal2_impl__family_list() from public, anon, authenticated;
grant execute on function private.aal2_impl__family_invite_create() to service_role;
grant execute on function private.aal2_impl__family_invite_claim(text) to service_role;
grant execute on function private.aal2_impl__family_link_respond(uuid, boolean) to service_role;
grant execute on function private.aal2_impl__family_link_revoke(uuid) to service_role;
grant execute on function private.aal2_impl__family_list() to service_role;

commit;
 then
    raise exception 'family_invalid_invite';
  end if;

  select * into invite
  from public.family_invites i
  where i.code_hash = encode(
    extensions.digest(convert_to(lower(btrim(p_code)), 'UTF8'), 'sha256'),
    'hex'
  )
    and i.consumed_at is null
    and i.expires_at > now()
  for update;

  if not found then raise exception 'family_invalid_invite'; end if;
  if invite.creator_id = me then raise exception 'family_cannot_link_self'; end if;

  select p.birth_date into creator_birth
  from public.profiles p
  where p.id = invite.creator_id and p.deactivated_at is null;

  select p.birth_date into claimant_birth
  from public.profiles p
  where p.id = me and p.deactivated_at is null;

  if creator_birth is null or claimant_birth is null then
    raise exception 'family_age_unknown';
  end if;
  if creator_birth > (current_date - interval '13 years')::date
     or claimant_birth > (current_date - interval '13 years')::date then
    raise exception 'family_minimum_age';
  end if;

  if creator_birth <= (current_date - interval '18 years')::date
     and claimant_birth > (current_date - interval '18 years')::date then
    guardian := invite.creator_id;
    teen := me;
  elsif claimant_birth <= (current_date - interval '18 years')::date
     and creator_birth > (current_date - interval '18 years')::date then
    guardian := me;
    teen := invite.creator_id;
  else
    raise exception 'family_requires_adult_and_teen';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('shiqi:family:link:' || guardian::text || ':' || teen::text, 0)
  );

  if exists (
    select 1 from public.family_links l
    where l.guardian_id = guardian and l.teen_id = teen
      and l.status in ('pending', 'active')
  ) then
    raise exception 'family_already_linked';
  end if;

  insert into public.family_links (guardian_id, teen_id, status)
  values (guardian, teen, 'pending')
  returning id into link_id;

  update public.family_invites set consumed_at = now() where id = invite.id;
  return link_id;
end
$function$;

create or replace function private.aal2_impl__family_link_respond(p_link uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  me uuid := (select auth.uid());
  changed integer;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_accept is null then raise exception 'family_invalid_response'; end if;

  update public.family_links
  set status = case when p_accept then 'active' else 'declined' end,
      decided_at = now()
  where id = p_link
    and teen_id = me
    and status = 'pending';

  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'family_request_not_found'; end if;
end
$function$;

create or replace function private.aal2_impl__family_link_revoke(p_link uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  me uuid := (select auth.uid());
  changed integer;
begin
  if me is null then raise exception 'not_authenticated'; end if;

  update public.family_links
  set status = 'revoked', revoked_at = now()
  where id = p_link
    and (guardian_id = me or teen_id = me)
    and status in ('pending', 'active');

  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'family_link_not_found'; end if;
end
$function$;

create or replace function private.aal2_impl__family_list()
returns table (
  id uuid,
  other_user_id uuid,
  other_username text,
  other_display_name text,
  my_role text,
  status text,
  created_at timestamptz,
  decided_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    l.id,
    case when l.guardian_id = (select auth.uid()) then l.teen_id else l.guardian_id end,
    p.username,
    p.display_name,
    case when l.guardian_id = (select auth.uid()) then 'guardian' else 'teen' end,
    l.status,
    l.created_at,
    l.decided_at
  from public.family_links l
  join public.profiles p
    on p.id = case when l.guardian_id = (select auth.uid()) then l.teen_id else l.guardian_id end
  where (l.guardian_id = (select auth.uid()) or l.teen_id = (select auth.uid()))
    and l.status in ('pending', 'active')
  order by l.created_at desc
  limit 20
$function$;

create or replace function public.family_invite_create()
returns text
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return private.aal2_impl__family_invite_create();
end
$function$;

create or replace function public.family_invite_claim(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return private.aal2_impl__family_invite_claim($1);
end
$function$;

create or replace function public.family_link_respond(p_link uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  perform private.aal2_impl__family_link_respond($1, $2);
end
$function$;

create or replace function public.family_link_revoke(p_link uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  perform private.aal2_impl__family_link_revoke($1);
end
$function$;

create or replace function public.family_list()
returns table (
  id uuid,
  other_user_id uuid,
  other_username text,
  other_display_name text,
  my_role text,
  status text,
  created_at timestamptz,
  decided_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  perform private.assert_aal2();
  return query select * from private.aal2_impl__family_list();
end
$function$;

revoke all on function public.family_invite_create() from public, anon;
revoke all on function public.family_invite_claim(text) from public, anon;
revoke all on function public.family_link_respond(uuid, boolean) from public, anon;
revoke all on function public.family_link_revoke(uuid) from public, anon;
revoke all on function public.family_list() from public, anon;
grant execute on function public.family_invite_create() to authenticated;
grant execute on function public.family_invite_claim(text) to authenticated;
grant execute on function public.family_link_respond(uuid, boolean) to authenticated;
grant execute on function public.family_link_revoke(uuid) to authenticated;
grant execute on function public.family_list() to authenticated;

revoke all on function private.aal2_impl__family_invite_create() from public, anon, authenticated;
revoke all on function private.aal2_impl__family_invite_claim(text) from public, anon, authenticated;
revoke all on function private.aal2_impl__family_link_respond(uuid, boolean) from public, anon, authenticated;
revoke all on function private.aal2_impl__family_link_revoke(uuid) from public, anon, authenticated;
revoke all on function private.aal2_impl__family_list() from public, anon, authenticated;
grant execute on function private.aal2_impl__family_invite_create() to service_role;
grant execute on function private.aal2_impl__family_invite_claim(text) to service_role;
grant execute on function private.aal2_impl__family_link_respond(uuid, boolean) to service_role;
grant execute on function private.aal2_impl__family_link_revoke(uuid) to service_role;
grant execute on function private.aal2_impl__family_list() to service_role;

commit;
