drop trigger if exists music_limits_fav on public.music_favorites;
drop trigger if exists music_limits_pl on public.playlists;
drop trigger if exists music_limits_plt on public.playlist_tracks;
drop function if exists private.music_limits();

create or replace function private.limit_music_favorites() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.music_favorites where user_id = new.user_id) >= 500 then raise exception 'music_limit'; end if;
  return new;
end; $$;
create or replace function private.limit_playlists() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.playlists where owner_id = new.owner_id) >= 30 then raise exception 'music_limit'; end if;
  return new;
end; $$;
create or replace function private.limit_playlist_tracks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.playlist_tracks where playlist_id = new.playlist_id) >= 200 then raise exception 'music_limit'; end if;
  return new;
end; $$;
create trigger music_limits_fav before insert on public.music_favorites for each row execute function private.limit_music_favorites();
create trigger music_limits_pl before insert on public.playlists for each row execute function private.limit_playlists();
create trigger music_limits_plt before insert on public.playlist_tracks for each row execute function private.limit_playlist_tracks();
