-- Allow users to read the profile of the other participant in a pending or accepted friendship.
-- This is required for both the sender's outgoing request and the recipient's inbox entry.
drop policy if exists profiles_select_visible on public.profiles;

create policy profiles_select_visible
on public.profiles
for select
to authenticated
using (
  (select auth.uid()) = id
  or (
    deactivated_at is null
    and private.shares_server_with(id)
  )
  or exists (
    select 1
    from public.friendships f
    where f.status in ('pending', 'accepted')
      and (select auth.uid()) in (f.user_a, f.user_b)
      and profiles.id in (f.user_a, f.user_b)
  )
);
