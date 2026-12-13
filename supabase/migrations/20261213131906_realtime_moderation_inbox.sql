create table private.moderation_events(
 id uuid primary key default gen_random_uuid(),
 server_id uuid not null references public.servers on delete cascade,
 recipient uuid references auth.users on delete cascade,
 report_id bigint references private.server_reports on delete cascade,
 kind text not null, happened timestamptz not null default clock_timestamp()
);
create index moderation_personal on private.moderation_events(recipient,happened desc);
create index moderation_team on private.moderation_events(server_id,happened desc) where report_id is not null;
create table private.moderation_reads(
 viewer uuid references auth.users on delete cascade,
 event_id uuid references private.moderation_events on delete cascade,
 primary key(viewer,event_id)
);
alter table private.moderation_events enable row level security;
alter table private.moderation_reads enable row level security;
revoke all on private.moderation_events,private.moderation_reads from public,anon,authenticated;

-- Realtime transmits only opaque identifiers. Details require the protected RPC.
create table public.moderation_signals(id uuid primary key references private.moderation_events on delete cascade);
alter table public.moderation_signals enable row level security;
revoke all on public.moderation_signals from public,anon,authenticated;
grant select on public.moderation_signals to authenticated;
create function private.can_read_moderation_event(eid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
  select from private.moderation_events e left join private.server_reports r on r.id=e.report_id
  where e.id=eid and (e.recipient=auth.uid() or (
   r.decision is null and r.author_id<>auth.uid() and r.reporter<>auth.uid()
   and public.is_server_member(e.server_id) and public.has_server_permission(e.server_id,'moderate_members')
   and private.can_view_channel(r.channel_id)
   and private.server_role_position(e.server_id,auth.uid())>private.server_role_position(e.server_id,r.author_id)
  )))
$$;
revoke all on function private.can_read_moderation_event(uuid) from public,anon;
grant execute on function private.can_read_moderation_event(uuid) to authenticated;
create policy own_signal on public.moderation_signals for select to authenticated using(private.can_read_moderation_event(id));
do $$ begin
 if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables) then
  alter publication supabase_realtime add table public.moderation_signals;
 end if;
end $$;

create function private.emit_moderation_event() returns trigger language plpgsql security definer set search_path='' as $$
declare uid uuid; rid bigint; event_kind text; eid uuid;
begin
 case tg_table_name
 when 'server_reports' then rid:=new.id; event_kind:='report';
 when 'server_bans' then uid:=new.user_id; event_kind:='ban';
 when 'member_actions' then uid:=new.member_id; event_kind:=new.action;
 when 'appeals' then uid:=new.claimant; event_kind:=case when new.accepted then 'accepted' else 'denied' end;
 end case;
 insert into private.moderation_events(server_id,recipient,report_id,kind)
 values(new.server_id,uid,rid,event_kind) returning id into eid;
 insert into public.moderation_signals values(eid);
 return new;
end $$;
revoke all on function private.emit_moderation_event() from public,anon,authenticated;
create trigger moderation_report after insert on private.server_reports for each row execute function private.emit_moderation_event();
create trigger moderation_action after insert on private.member_actions for each row execute function private.emit_moderation_event();
create trigger moderation_ban after insert on public.server_bans for each row execute function private.emit_moderation_event();
create trigger moderation_decision after update of accepted on private.appeals for each row when (old.accepted is null and new.accepted is not null) execute function private.emit_moderation_event();

create function public.moderation_inbox(p_read uuid[] default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 perform private.assert_aal2();
 if u is null then raise exception 'not_authenticated'; end if;
 if p_read is not null then
  insert into private.moderation_reads(viewer,event_id)
  select u,id from unnest(p_read[1:30]) id where private.can_read_moderation_event(id) on conflict do nothing;
 end if;
 return (select coalesce(jsonb_agg(to_jsonb(q) order by q.happened desc),'[]') from (
  select e.id,e.kind,e.happened,s.name as server,e.server_id,m.viewer is null as unread
  from private.moderation_events e join public.servers s on s.id=e.server_id
  left join private.moderation_reads m on m.event_id=e.id and m.viewer=u
  where (e.recipient=u or (e.report_id is not null and exists(select from public.server_members sm where sm.server_id=e.server_id and sm.user_id=u)))
   and private.can_read_moderation_event(e.id)
  order by e.happened desc limit 30
 ) q);
end $$;
revoke all on function public.moderation_inbox(uuid[]) from public,anon;
grant execute on function public.moderation_inbox(uuid[]) to authenticated;
