begin;
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
 r jsonb; h uuid; k text; k2 text;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.servers(id,name,owner_id) values(s,'Teste',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
 set local role authenticated;
 r:=public.server_hooks_admin(s,'create',null,'Agenda');
 h:=(r->>'id')::uuid;k:=r->>'secret';
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
  perform public.server_hooks_admin(s,'list');
  raise exception 'unauthorized';
 exception when others then if sqlerrm<>'missing_permission:manage_server' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',a::text,true);
 set local role anon;
 perform public.receive_server_hook(k,'teste');
 begin
  perform public.receive_server_hook(k,'teste');
  raise exception 'rate';
 exception when others then if sqlerrm<>'delivery_rate_limit' then raise; end if; end;
 set local role authenticated;
 r:=public.server_hooks_admin(s,'list');
 if strpos(r::text,k)>0 or r#>>'{0,events,0,body}' is distinct from 'teste' then raise exception 'listing'; end if;
 perform public.server_hooks_admin(s,'pause',h);
 begin
  perform public.receive_server_hook(k,'teste');
  raise exception 'pause';
 exception when others then if sqlerrm<>'invalid_delivery' then raise; end if; end;
 perform public.server_hooks_admin(s,'resume',h);
 k2:=public.server_hooks_admin(s,'rotate',h)->>'secret';
 begin
  perform public.receive_server_hook(k,'teste');
  raise exception 'rotate';
 exception when others then if sqlerrm<>'invalid_delivery' then raise; end if; end;
 reset role;
 for i in 1..11 loop
  update private.server_hooks set last_at=null where id=h;
  perform public.receive_server_hook(k2,i::text);
 end loop;
 if jsonb_array_length(public.server_hooks_admin(s,'list')->0->'events')<>10 then raise exception 'limit'; end if;
 perform public.server_hooks_admin(s,'delete',h);
 begin
  perform public.receive_server_hook(k2,'teste');
  raise exception 'delete';
 exception when others then if sqlerrm<>'invalid_delivery' then raise; end if; end;
 if (select count(*) from public.server_audit_logs where server_id=s and details?'hook')<>5
 or exists(select from public.server_audit_logs l where server_id=s and (strpos(l::text,k)>0 or strpos(l::text,k2)>0))
 then raise exception 'audit'; end if;
end $test$;
rollback;
