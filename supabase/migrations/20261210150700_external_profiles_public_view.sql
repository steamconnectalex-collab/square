-- Public, non-secret provider identities for profile cards.
-- Mirrors profiles_full visibility and never exposes OAuth tokens or internal IDs.

create or replace function public.external_profiles(p_ids uuid[])
returns table (
  user_id uuid,
  provider text,
  display_name text,
  avatar_url text,
  profile_url text,
  connected_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select (select auth.uid()) as uid)
  select ec.user_id, ec.provider, ec.display_name, ec.avatar_url, ec.profile_url, ec.connected_at
  from public.external_connections ec
  join public.profiles p on p.id = ec.user_id
  cross join me
  cross join lateral (
    select (p.id = me.uid) or (
      case coalesce(p.settings->>'profile_share', 'all')
        when 'friends' then fr.is_friend
        when 'small' then fr.is_friend or sm.small
        else true
      end
    ) as full
    from (
      select exists (
        select 1 from public.friendships f
        where f.status = 'accepted'
          and f.user_a = least(me.uid, p.id)
          and f.user_b = greatest(me.uid, p.id)
      ) as is_friend
    ) fr,
    (
      select exists (
        select 1
        from public.server_members a
        join public.server_members b on b.server_id = a.server_id
        where a.user_id = me.uid
          and b.user_id = p.id
          and (select count(*) from public.server_members x where x.server_id = a.server_id) <= 200
      ) as small
    ) sm
  ) visibility
  where me.uid is not null
    and ec.user_id = any(p_ids[1:200])
    and (ec.user_id = me.uid or (p.deactivated_at is null and private.shares_server_with(p.id)))
    and visibility.full
  order by ec.connected_at desc;
$$;

revoke all on function public.external_profiles(uuid[]) from public, anon;
grant execute on function public.external_profiles(uuid[]) to authenticated;
