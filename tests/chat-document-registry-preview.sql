begin;
do $t$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid(); d uuid; m bigint; m2 bigint; m3 bigint; x uuid;
begin
 insert into auth.users(id) values(a),(b);
 insert into public.servers(id,name,owner_id) values(s,'Document test',a);
 insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
 insert into public.channels(id,server_id,name,kind) values(c,s,'One','text'),(c2,s,'Two','text');
 insert into public.messages(author_id,channel_id,content) values(a,c,'Doc fixture') returning id into m;
 insert into public.messages(author_id,channel_id,content) values(b,c,'Other author') returning id into m2;
 insert into public.messages(author_id,channel_id,content) values(a,c2,'Other channel') returning id into m3;
 insert into private.chat_document_records(owner_id,channel_id,original_name,extension,mime_type,byte_size)
 values(a,c,'test.pdf','pdf','application/pdf',32) returning id into d;
 if not exists(select 1 from private.chat_document_records where id=d and object_path=a::text||'/doc-'||d::text||'.pdf') then raise exception 'path mismatch';end if;
 begin update private.chat_document_records set message_id=m where id=d;raise exception 'unvalidated publication allowed';exception when check_violation then null;end;
 begin update private.chat_document_records set owner_id=b where id=d;raise exception 'owner changed';exception when check_violation then null;end;
 begin insert into private.chat_document_records(owner_id,channel_id,original_name,extension,mime_type,byte_size) values(a,c,'a.pdf','pdf','application/zip',32);raise exception 'bad mime allowed';exception when check_violation then null;end;
 begin insert into private.chat_document_records(owner_id,channel_id,original_name,extension,mime_type,byte_size) values(a,c,'../a.pdf','pdf','application/pdf',32);raise exception 'bad name allowed';exception when check_violation then null;end;
 begin insert into private.chat_document_records(owner_id,channel_id,original_name,extension,mime_type,byte_size) values(a,c,'a.pdf','pdf','application/pdf',15728641);raise exception 'oversize allowed';exception when check_violation then null;end;
 begin update private.chat_document_records set validated_at=now(),sha256=decode('00','hex') where id=d;raise exception 'bad hash allowed';exception when check_violation then null;end;
 update private.chat_document_records set validated_at=now(),sha256=decode(repeat('ab',32),'hex') where id=d;
 begin update private.chat_document_records set message_id=m2 where id=d;raise exception 'wrong author allowed';exception when check_violation then null;end;
 begin update private.chat_document_records set message_id=m3 where id=d;raise exception 'wrong channel allowed';exception when check_violation then null;end;
 update private.chat_document_records set message_id=m where id=d;
 if not exists(select 1 from private.chat_document_records where id=d and published_at is not null) then raise exception 'publish failed';end if;
 begin update private.chat_document_records set message_id=null where id=d;raise exception 'unlink allowed';exception when check_violation then null;end;
 for i in 1..5 loop
 insert into private.chat_document_records(owner_id,channel_id,original_name,extension,mime_type,byte_size) values(a,c,'next.pdf','pdf','application/pdf',20) returning id into x;
 update private.chat_document_records set validated_at=now(),sha256=decode(repeat('cd',32),'hex') where id=x;
 if i<5 then update private.chat_document_records set message_id=m where id=x;
 else begin update private.chat_document_records set message_id=m where id=x;raise exception 'sixth file accepted';exception when check_violation then null;end;end if;
 end loop;
 delete from public.messages where id=m;
 if not exists(select 1 from private.chat_document_records where id=d and message_id is null and published_at is not null) then raise exception 'cleanup ledger lost';end if;
 begin update private.chat_document_records set message_id=m3 where id=d;raise exception 'republish allowed';exception when check_violation then null;end;
 if has_table_privilege('authenticated','private.chat_document_records','SELECT') or has_table_privilege('anon','private.chat_document_records','INSERT') or has_table_privilege('service_role','private.chat_document_records','INSERT') then raise exception 'ledger exposed';end if;
end $t$;
select 'document registry: OK' as result;
rollback;