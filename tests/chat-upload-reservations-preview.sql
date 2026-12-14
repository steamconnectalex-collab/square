begin;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); live text; expired text; other_path text; claimed text;
begin
 insert into auth.users(id) values(a),(b);
 insert into public.servers(id,name,owner_id) values(s,'Upload lifecycle test',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
 insert into public.channels(id,server_id,name,kind) values(c,s,'Test','text');
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',a,'aal','aal1')::text,true);
 set local role authenticated;
 live:=public.reserve_chat_upload('jpg'); expired:=public.reserve_chat_upload('gif');
 begin perform public.claim_expired_chat_uploads(a); raise exception 'client claim allowed'; exception when insufficient_privilege then null; end;
 insert into public.messages(channel_id,content,attachment_path) values(c,'Published',live);
 reset role;
 if exists(select 1 from private.chat_upload_reservations where path=live) then raise exception 'published reservation not consumed'; end if;
 update private.chat_upload_reservations set expires_at=now()-interval '1 hour' where path=expired;
 set local role authenticated;
 begin
   insert into public.messages(channel_id,content,attachment_path) values(c,'Expired',expired);
   raise exception 'expired published';
 exception when check_violation then if sqlerrm<>'upload_reservation_expired' then raise; end if; end;
 reset role;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',b,'aal','aal1')::text,true);
 set local role authenticated;
 other_path:=public.reserve_chat_upload('jpg');
 begin
   insert into public.messages(channel_id,content,attachment_path) values(c,'Foreign',expired);
   raise exception 'foreign reservation used';
 exception when check_violation then null; end;
 reset role;
 update private.chat_upload_reservations set expires_at=now()-interval '1 hour' where path=other_path;
 set local role service_role;
 select x into claimed from public.claim_expired_chat_uploads(a) x;
 if claimed is distinct from expired then raise exception 'claim mismatch'; end if;
 if exists(select 1 from public.claim_expired_chat_uploads(a)) then raise exception 'duplicate claim'; end if;
 perform public.finish_expired_chat_upload(a,expired);
 reset role;
 if exists(select 1 from private.chat_upload_reservations where path=expired) then raise exception 'finish failed'; end if;
 if not exists(select 1 from private.chat_upload_reservations where path=other_path) then raise exception 'other owner affected'; end if;
 if not exists(select 1 from public.messages where attachment_path=live) then raise exception 'published changed'; end if;
end;
$test$;
rollback;