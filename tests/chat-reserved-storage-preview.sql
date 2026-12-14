begin;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); live text; expired text;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',a,'aal','aal1')::text,true);
 set local role authenticated;
 live:=public.reserve_chat_upload('jpg'); expired:=public.reserve_chat_upload('gif');
 if not private.can_upload_reserved_chat_path(live) then raise exception 'reserved path denied'; end if;
 if private.can_upload_reserved_chat_path(a||'/draft-unreserved.jpg') then raise exception 'unreserved path allowed'; end if;
 insert into storage.objects(bucket_id,name) values('attachments',live);
 begin
   insert into storage.objects(bucket_id,name) values('attachments',a||'/draft-unreserved.jpg');
   raise exception 'unreserved storage insert allowed';
 exception when insufficient_privilege then null; end;
 reset role;
 update private.chat_upload_reservations set expires_at=now()-interval '1 hour' where path=expired;
 set local role authenticated;
 if private.can_upload_reserved_chat_path(expired) then raise exception 'expired upload allowed'; end if;
 begin
   insert into storage.objects(bucket_id,name) values('attachments',expired);
   raise exception 'expired storage insert allowed';
 exception when insufficient_privilege then null; end;
 insert into storage.objects(bucket_id,name) values('attachments',a||'/legacy-test.jpg');
 reset role;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',b,'aal','aal1')::text,true);
 set local role authenticated;
 if private.can_upload_reserved_chat_path(live) then raise exception 'foreign path allowed'; end if;
 reset role;
end;
$test$;
rollback;