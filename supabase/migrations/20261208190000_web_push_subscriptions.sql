-- Web Push subscriptions are private device credentials. Only service_role can read or mutate them.
create table if not exists public.web_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null check (endpoint ~ '^https://'),
  p256dh text not null check (length(p256dh) between 20 and 256),
  auth text not null check (length(auth) between 8 and 256),
  expiration_time timestamptz,
  user_agent text check (user_agent is null or length(user_agent) <= 512),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);
create index if not exists web_push_subscriptions_user_idx on public.web_push_subscriptions(user_id);
alter table public.web_push_subscriptions enable row level security;

-- One delivery per message and recipient prevents replaying a push endpoint.
create table if not exists public.web_push_deliveries (
  message_id bigint not null references public.messages(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  claimed_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (message_id, recipient_id)
);
alter table public.web_push_deliveries enable row level security;
revoke all on public.web_push_deliveries from public, anon, authenticated;
grant select, insert, update, delete on public.web_push_deliveries to service_role;

revoke all on public.web_push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.web_push_subscriptions to service_role;

create or replace function public.web_push_message_targets(p_message_id bigint, p_author uuid)
returns table (
  recipient_id uuid, server_id uuid, channel_id uuid, channel_name text,
  sender_name text, sender_username text, message_content text,
  is_dm boolean, is_request boolean, mention boolean, everyone boolean, role_mention boolean
)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_message public.messages%rowtype;
  v_channel public.channels%rowtype;
  v_sender public.profiles%rowtype;
begin
  select * into v_message from public.messages m
   where m.id = p_message_id and m.author_id = p_author;
  if not found then return; end if;
  select * into v_channel from public.channels c where c.id = v_message.channel_id;
  if not found then return; end if;
  select * into v_sender from public.profiles p where p.id = p_author;

  if v_channel.kind = 'dm' then
    return query
    select recipient.id, null::uuid, v_channel.id, 'mensagem direta'::text,
      coalesce(v_sender.display_name, v_sender.username, 'Alguém'),
      coalesce(v_sender.username, ''), v_message.content, true, (dm.state = 'request'),
      false, false, false
    from public.dm_members dm
    join public.profiles recipient on recipient.id = dm.user_id
    where dm.channel_id = v_channel.id and dm.user_id <> p_author
      and dm.state in ('active', 'request')
      and recipient.deactivated_at is null
      and coalesce(recipient.settings->>'n_desktop', 'false') = 'true'
      and coalesce(recipient.presence, 'online') <> 'dnd'
      and not (coalesce((recipient.settings->>'streamer')::boolean, false)
        and coalesce((recipient.settings->>'s_mute_notif')::boolean, true))
      and private.dm_allowed(p_author, dm.user_id)
      and (dm.state <> 'request' or private.dm_request_recipient_allows(p_author, dm.user_id));
    return;
  end if;

  if v_channel.server_id is null or v_channel.kind <> 'text' then return; end if;

  return query
  select recipient.id, v_channel.server_id, v_channel.id, coalesce(v_channel.name, 'canal'),
    coalesce(v_sender.display_name, v_sender.username, 'Alguém'),
    coalesce(v_sender.username, ''), v_message.content, false, false,
    position('@' || lower(recipient.username) in lower(v_message.content)) > 0,
    (v_message.content ~* '(^|[^[:alnum:]_])@(everyone|here)([^[:alnum:]_]|$)'),
    exists (
      select 1
      from public.server_member_roles assigned_role
      where assigned_role.server_id = v_channel.server_id
        and assigned_role.user_id = recipient.id
        and position('<@&' || assigned_role.role_id::text || '>' in v_message.content) > 0
    )
  from public.server_members member
  join public.profiles recipient on recipient.id = member.user_id
  where member.server_id = v_channel.server_id and member.user_id <> p_author
    and recipient.deactivated_at is null
    and coalesce(recipient.settings->>'n_desktop', 'false') = 'true'
    and coalesce(recipient.presence, 'online') <> 'dnd'
    and not (coalesce((recipient.settings->>'streamer')::boolean, false)
      and coalesce((recipient.settings->>'s_mute_notif')::boolean, true))
    and private.has_channel_permission(v_channel.id, 'view_channel', member.user_id);
end;
$function$;

revoke all on function public.web_push_message_targets(bigint, uuid) from public, anon, authenticated;
grant execute on function public.web_push_message_targets(bigint, uuid) to service_role;
