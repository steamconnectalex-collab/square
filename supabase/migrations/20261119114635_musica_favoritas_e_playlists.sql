create table if not exists public.music_favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  track_id text not null check (char_length(track_id) between 1 and 80),
  track jsonb not null check (pg_column_size(track) <= 2000),
  created_at timestamptz not null default now(),
  primary key (user_id, track_id)
);
create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now()
);
create index if not exists playlists_owner_idx on public.playlists (owner_id);
create table if not exists public.playlist_tracks (
  id bigint generated always as identity primary key,
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  position integer not null default 0,
  track jsonb not null check (pg_column_size(track) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists playlist_tracks_pl_idx on public.playlist_tracks (playlist_id, position);

alter table public.music_favorites enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_tracks enable row level security;
revoke all on public.music_favorites, public.playlists, public.playlist_tracks from anon, authenticated;
grant select, delete on public.music_favorites to authenticated;
grant insert (track_id, track) on public.music_favorites to authenticated;
grant select, delete on public.playlists to authenticated;
grant insert (name), update (name) on public.playlists to authenticated;
grant select, delete on public.playlist_tracks to authenticated;
grant insert (playlist_id, track, position) on public.playlist_tracks to authenticated;

drop policy if exists mf_own on public.music_favorites;
create policy mf_own on public.music_favorites for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists pl_own on public.playlists;
create policy pl_own on public.playlists for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists plt_own on public.playlist_tracks;
create policy plt_own on public.playlist_tracks for all to authenticated
  using (exists (select 1 from public.playlists p where p.id = playlist_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.playlists p where p.id = playlist_id and p.owner_id = (select auth.uid())));

create or replace function private.music_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'music_favorites' and (select count(*) from public.music_favorites where user_id = new.user_id) >= 500 then raise exception 'music_limit'; end if;
  if tg_table_name = 'playlists' and (select count(*) from public.playlists where owner_id = new.owner_id) >= 30 then raise exception 'music_limit'; end if;
  if tg_table_name = 'playlist_tracks' and (select count(*) from public.playlist_tracks where playlist_id = new.playlist_id) >= 200 then raise exception 'music_limit'; end if;
  return new;
end;
$$;
drop trigger if exists music_limits_fav on public.music_favorites;
create trigger music_limits_fav before insert on public.music_favorites for each row execute function private.music_limits();
drop trigger if exists music_limits_pl on public.playlists;
create trigger music_limits_pl before insert on public.playlists for each row execute function private.music_limits();
drop trigger if exists music_limits_plt on public.playlist_tracks;
create trigger music_limits_plt before insert on public.playlist_tracks for each row execute function private.music_limits();
