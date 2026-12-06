-- Revalida as permissões atuais em todas as DMs, inclusive conversas antigas.
-- DMs entre amigos continuam permitidas; para não amigos, os dois lados precisam
-- permitir mensagens de membros dos servidores compartilhados.
begin;

create or replace function private.dm_allowed(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select a is not null
    and b is not null
    and a <> b
    and not exists (
      select 1 from public.blocks
      where (blocker = a and blocked = b)
         or (blocker = b and blocked = a)
    )
    and (
      exists (
        select 1
        from public.friendships f
        where f.status = 'accepted'
          and f.user_a = least(a, b)
          and f.user_b = greatest(a, b)
      )
      or exists (
        select 1
        from public.server_members sender_member
        join public.server_members recipient_member
          on recipient_member.server_id = sender_member.server_id
        join public.profiles sender_profile on sender_profile.id = a
        join public.profiles recipient_profile on recipient_profile.id = b
        where sender_member.user_id = a
          and recipient_member.user_id = b
          and coalesce(
            recipient_profile.settings->'dm_over'->sender_member.server_id::text->>'allow',
            recipient_profile.settings->>'dm_allow',
            'true'
          ) <> 'false'
          and coalesce(
            sender_profile.settings->'dm_over'->sender_member.server_id::text->>'allow',
            sender_profile.settings->>'dm_allow',
            'true'
          ) <> 'false'
      )
    )
$function$;

-- A política messages_select_member usa is_channel_member. Antes, qualquer
-- linha em dm_members bastava para ler o histórico, mesmo após fechar DMs.
create or replace function private.is_channel_member(p_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.channels c
    join public.server_members m on m.server_id = c.server_id
    where c.id = p_channel
      and c.kind = 'text'
      and m.user_id = (select auth.uid())
  )
  or exists (
    select 1
    from public.channels c
    join public.dm_members mine on mine.channel_id = c.id
    join public.dm_members other_member
      on other_member.channel_id = c.id
     and other_member.user_id <> mine.user_id
    where c.id = p_channel
      and c.kind = 'dm'
      and mine.user_id = (select auth.uid())
      and private.dm_allowed(mine.user_id, other_member.user_id)
  )
$function$;

-- A mesma regra vale para enviar mensagens. O estado "request" continua
-- controlando a caixa de solicitações; a permissão de envio é sempre revalidada.
create or replace function private.can_post(p_channel uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.channels c
    join public.server_members m on m.server_id = c.server_id
    where c.id = p_channel
      and c.kind = 'text'
      and m.user_id = (select auth.uid())
  )
  or exists (
    select 1
    from public.dm_members sender_member
    join public.dm_members recipient_member
      on recipient_member.channel_id = sender_member.channel_id
     and recipient_member.user_id <> sender_member.user_id
    where sender_member.channel_id = p_channel
      and sender_member.user_id = (select auth.uid())
      and private.dm_allowed(sender_member.user_id, recipient_member.user_id)
      and (
        recipient_member.state <> 'request'
        or private.dm_request_recipient_allows(sender_member.user_id, recipient_member.user_id)
      )
  )
$function$;

-- Ao abrir uma DM com não amigo, também respeita a preferência de quem inicia
-- a conversa. A preferência do destinatário continua definindo se vira request.
create or replace function private.aal2_impl__open_dm(p_other uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  me uuid := auth.uid();
  ch uuid;
  cfg jsonb;
  mycfg jsonb;
  v_allow boolean;
  v_noreq boolean;
  st text := 'active';
  fr boolean;
begin
  if me is null then raise exception 'not_authenticated'; end if;
  if p_other is null or p_other = me then raise exception 'cannot_add_self'; end if;
  if exists (
    select 1 from public.blocks
    where (blocker = me and blocked = p_other)
       or (blocker = p_other and blocked = me)
  ) then raise exception 'dm_closed'; end if;

  fr := exists (
    select 1 from public.friendships
    where user_a = least(me, p_other)
      and user_b = greatest(me, p_other)
      and status = 'accepted'
  );

  if not fr then
    if not exists (
      select 1
      from public.server_members a
      join public.server_members b on b.server_id = a.server_id
      where a.user_id = me and b.user_id = p_other
    ) then
      raise exception 'not_friends';
    end if;

    select coalesce(settings, '{}'::jsonb)
      into cfg from public.profiles where id = p_other;
    select coalesce(settings, '{}'::jsonb)
      into mycfg from public.profiles where id = me;

    select bool_or(q.ea), bool_or(q.ea and q.sa and not q.er)
      into v_allow, v_noreq
    from (
      select
        coalesce(
          (cfg->'dm_over'->(a.server_id::text)->>'allow')::boolean,
          coalesce((cfg->>'dm_allow')::boolean, true)
        ) as ea,
        coalesce(
          (mycfg->'dm_over'->(a.server_id::text)->>'allow')::boolean,
          coalesce((mycfg->>'dm_allow')::boolean, true)
        ) as sa,
        coalesce(
          (cfg->'dm_over'->(a.server_id::text)->>'req')::boolean,
          coalesce((cfg->>'dm_requests')::boolean, true)
        ) as er
      from public.server_members a
      join public.server_members b on b.server_id = a.server_id
      where a.user_id = me and b.user_id = p_other
    ) q;

    if not coalesce(v_allow, false) then raise exception 'dm_closed'; end if;
    if not private.dm_allowed(me, p_other) then
      raise exception 'dm_closed';
    end if;
    if not coalesce(v_noreq, false) then st := 'request'; end if;
  end if;

  perform pg_advisory_xact_lock(hashtext(least(me, p_other)::text || greatest(me, p_other)::text));
  select d1.channel_id into ch
  from public.dm_members d1
  join public.dm_members d2 on d2.channel_id = d1.channel_id
  where d1.user_id = me and d2.user_id = p_other
  limit 1;

  if ch is null then
    insert into public.channels (server_id, name, kind)
    values (null, 'dm', 'dm')
    returning id into ch;
    insert into public.dm_members (channel_id, user_id, state)
    values (ch, me, 'active'), (ch, p_other, st);
  end if;

  return ch;
end
$function$;

commit;
