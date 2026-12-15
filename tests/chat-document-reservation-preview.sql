begin;
do $t$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid; x uuid; path text; i integer;
begin
 insert into auth.users(id) values(a),(b);
 insert into public.servers(id,name,owner_id) values(s,'Document reservation test',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner');
 insert into public.channels(id,server_id,name,kind) values(c,s,'Docs','text');
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',b,'aal','aal1')::text,true);
 set local role authenticated;
 begin perform public.reserve_chat_document(c,'test.pdf','pdf','application/pdf',32); raise exception 'outsider reserved'; exception when insufficient_privilege then null;end;
 reset role;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',a,'aal','aal1')::text,true);
 set local role authenticated;
 d:=public.reserve_chat_document(c,'test.pdf','pdf','application/pdf',32);
 begin perform public.reserve_chat_document(c,'test.exe.pdf','pdf','application/pdf',32);raise exception 'bad name';exception when check_violation then null;end;
 begin perform public.reserve_chat_document(c,'test.pdf','pdf','application/pdf',15728641);raise exception 'oversize';exception when check_violation then null;end;
 begin perform public.confirm_chat_document_validation(a,d,32,'application/pdf',repeat('ab',32));raise exception 'client confirmed';exception when insufficient_privilege then null;end;
 for i in 1..19 loop
 x:=public.reserve_chat_document(c,'next.pdf','pdf','application/pdf',32);
 end loop;
 begin perform public.reserve_chat_document(c,'test.pdf','pdf','application/pdf',32);raise exception 'quota bypass';exception when check_violation then if sqlerrm<>'document_quota_exceeded' then raise;end if;end;
 reset role;
 select object_path into path from private.chat_document_records where id=d and owner_id=a and channel_id=c;
 if path is null then raise exception 'scope lost';end if;
 set local role service_role;
 if public.confirm_chat_document_validation(a,d,32,'application/pdf',repeat('ab',32)) then raise exception 'missing storage object accepted';end if;
 if public.confirm_chat_document_validation(b,d,32,'application/pdf',repeat('ab',32)) then raise exception 'wrong owner accepted';end if;
 reset role;
 -- SQL metadata fixture, not an actual uploaded file.
 insert into storage.objects(bucket_id,name,metadata) values('chat-documents',path,jsonb_build_object('size',32,'mimetype','application/pdf'));
 set local role service_role;
 if public.confirm_chat_document_validation(a,d,33,'application/pdf',repeat('ab',32)) then raise exception 'wrong size accepted';end if;
 if public.confirm_chat_document_validation(a,d,32,'application/pdf','bad') then raise exception 'wrong hash accepted';end if;
 if not public.confirm_chat_document_validation(a,d,32,'application/pdf',repeat('ab',32)) then raise exception 'confirmation failed';end if;
 if not public.confirm_chat_document_validation(a,d,32,'application/pdf',repeat('ab',32)) then raise exception 'idempotency failed';end if;
 if public.confirm_chat_document_validation(a,d,32,'application/pdf',repeat('cd',32)) then raise exception 'hash replaced';end if;
 reset role;
 if not exists(select 1 from private.chat_document_records where id=d and validated_at is not null and octet_length(sha256)=32 and published_at is null) then raise exception 'state mismatch';end if;
 if has_function_privilege('anon','public.reserve_chat_document(uuid,text,text,text,integer)','EXECUTE') or has_function_privilege('authenticated','public.confirm_chat_document_validation(uuid,uuid,integer,text,text)','EXECUTE') then raise exception 'privilege leak';end if;
end $t$;
select 'document reservation quota: OK' as result;
rollback;