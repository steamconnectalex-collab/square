create function public.moderation_stats(p_server uuid,p_days integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 tz constant text:='America/Sao_Paulo';
 today date:=(now() at time zone tz)::date;
 first_day date;
 since_at timestamptz;
begin
 perform private.assert_aal2();
 if auth.uid() is null or not coalesce(public.is_server_member(p_server)
   and public.has_server_permission(p_server,'moderate_members')
   and public.has_server_permission(p_server,'view_audit_log'),false)
 then raise exception 'stats_forbidden'; end if;
 if p_days is null or p_days not in (7,30,90) then raise exception 'invalid_period'; end if;
 first_day:=today-p_days+1;
 since_at:=first_day::timestamp at time zone tz;
 return (
 with events as (
  select created_at as ts,'report' as kind,null::uuid as actor from private.server_reports
   where server_id=p_server and created_at>=since_at
  union all select submitted,'appeal',null from private.appeals where server_id=p_server and submitted>=since_at
  union all select reviewed_at,'review',reviewer from private.server_reports where server_id=p_server and reviewed_at>=since_at
  union all select reviewed,'review',reviewer from private.appeals where server_id=p_server and reviewed>=since_at
  union all select created_at,action,actor_id from public.server_audit_logs
   where server_id=p_server and created_at>=since_at and action in ('member.warn','member.mute','member.banned')
 ), daily as (
  select first_day+i as day,count(*) filter(where kind='report') as reports,
   count(*) filter(where kind='appeal') as appeals,count(*) filter(where kind='review') as reviews,
   count(*) filter(where kind='member.warn') as warnings,count(*) filter(where kind='member.mute') as mutes,
   count(*) filter(where kind='member.banned') as bans
  from generate_series(0,p_days-1) i left join events on (ts at time zone tz)::date=first_day+i group by i
 ), staff as (
  select actor,count(*) filter(where kind='review') reviews,count(*) filter(where kind<>'review') measures
  from events where actor is not null group by actor
 )
 select jsonb_build_object('days',(select jsonb_agg(to_jsonb(d) order by day) from daily d),
 'staff',coalesce((select jsonb_agg(jsonb_build_object('name',coalesce(p.display_name,p.username,'Conta indisponível'),
 'reviews',reviews,'measures',measures) order by reviews+measures desc,actor)
 from staff left join public.profiles p on p.id=actor),'[]'::jsonb))
 );
end $$;
revoke all on function public.moderation_stats(uuid,integer) from public,anon;
grant execute on function public.moderation_stats(uuid,integer) to authenticated;
