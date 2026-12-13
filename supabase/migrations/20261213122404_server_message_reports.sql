create table private.server_reports(
 id bigint generated always as identity primary key,
 server_id uuid not null references public.servers on delete cascade,
 channel_id uuid not null references public.channels on delete cascade,
 message_id bigint not null, author_id uuid not null, reporter uuid not null,
 evidence text not null, sent_at timestamptz not null,
 reason text not null check(length(reason) between 1 and 500),
 created_at timestamptz not null default now(),
 decision text check(decision in ('resolved','dismissed')), reviewer uuid,
 note text check(length(note) between 1 and 500), reviewed_at timestamptz,
 unique(message_id,reporter)
);
alter table private.server_reports enable row level security;
revoke all on private.server_reports from public,anon,authenticated;
create index reports_queue on private.server_reports(server_id,(decision is null),id desc);
create index reports_rate on private.server_reports(reporter,created_at);

create function public.report_server_message(p_server uuid,p_message bigint,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 perform private.assert_aal2();
 if u is null or not coalesce(public.is_server_member(p_server),false)
 or nullif(trim(p_reason),'') is null or length(p_reason)>500 then raise exception 'report_invalid'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,33));
 if (select count(*) from private.server_reports where reporter=u and created_at>now()-interval '10 minutes')>=10
 then raise exception 'report_limit'; end if;
 insert into private.server_reports(server_id,channel_id,message_id,author_id,reporter,evidence,sent_at,reason)
 select p_server,c.id,m.id,m.author_id,u,
 left(coalesce(m.content,''),4000)||case when m.attachment_path is not null then ' [Anexo]' else '' end,
 m.created_at,trim(p_reason)
 from public.messages m join public.channels c on c.id=m.channel_id
 where m.id=p_message and c.server_id=p_server and m.author_id<>u and private.can_view_channel(c.id);
 if not found then raise exception 'report_invalid'; end if;
exception when unique_violation then raise exception 'report_duplicate';
end $$;

create function public.server_report_queue(p_server uuid,p_closed boolean,p_before bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); rank_now int;
begin
 perform private.assert_aal2();
 if u is null or not coalesce(public.is_server_member(p_server) and public.has_server_permission(p_server,'moderate_members'),false)
 then raise exception 'missing_permission:moderate_members'; end if;
 rank_now:=private.server_role_position(p_server,u);
 return (select coalesce(jsonb_agg(to_jsonb(q) order by q.id desc),'[]') from (
 select r.id,r.author_id,c.name as channel,r.evidence,r.sent_at,r.reason,r.created_at,r.decision,r.note,r.reviewed_at,r.reviewer
 from private.server_reports r join public.channels c on c.id=r.channel_id
 where r.server_id=p_server and r.author_id<>u and r.reporter<>u
 and (r.decision is not null)=p_closed and (p_before is null or r.id<p_before)
 and private.can_view_channel(r.channel_id) and rank_now>private.server_role_position(p_server,r.author_id)
 order by r.id desc limit 30) q);
end $$;

create function public.review_server_report(p_server uuid,p_id bigint,p_decision text,p_note text)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 perform private.assert_aal2();
 if u is null or not coalesce(public.is_server_member(p_server) and public.has_server_permission(p_server,'moderate_members'),false)
 then raise exception 'missing_permission:moderate_members'; end if;
 if p_decision is null or p_decision not in ('resolved','dismissed') or nullif(trim(p_note),'') is null or length(p_note)>500
 then raise exception 'report_invalid'; end if;
 update private.server_reports set decision=p_decision,note=trim(p_note),reviewer=u,reviewed_at=now()
 where id=p_id and server_id=p_server and decision is null and reporter<>u and author_id<>u
 and private.can_view_channel(channel_id)
 and private.server_role_position(p_server,u)>private.server_role_position(p_server,author_id);
 if not found then raise exception 'report_unavailable'; end if;
end $$;
revoke all on function public.report_server_message(uuid,bigint,text),public.server_report_queue(uuid,boolean,bigint),public.review_server_report(uuid,bigint,text,text) from public,anon;
grant execute on function public.report_server_message(uuid,bigint,text),public.server_report_queue(uuid,boolean,bigint),public.review_server_report(uuid,bigint,text,text) to authenticated;
