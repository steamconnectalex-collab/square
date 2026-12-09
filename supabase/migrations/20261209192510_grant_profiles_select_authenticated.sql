-- The profiles RLS policy already restricts rows to the current user,
-- friends, and members who share a server. The authenticated role also needs
-- the table-level SELECT privilege for PostgREST to evaluate that policy.
GRANT SELECT ON TABLE public.profiles TO authenticated;
