begin;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); token uuid:=gen_random_uuid(); first_id bigint; 
begin
  insert into auth.users(id) values(a),(b);
  insert into public.servers(id,name,owner_id) values(s,'Attachment retry test',a);
  insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
  insert into public.channels(id,server_id,name,kind) values(c,s,'Attachments','text');
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',a,'aal','aal1')::text,true);
  set local role authenticated;
  insert into public.messages(channel_id,content,attachment_path,attachment_send_id)
    values(c,'Original',a||'/first.jpg',token) returning id into first_id;
  begin
    insert into public.messages(channel_id,content,attachment_path,attachment_send_id)
      values(c,'Retry',a||'/first.jpg',token);
    raise exception 'duplicate accepted';
  exception when unique_violation then null; end;
  if (select count(*) from public.messages where author_id=a and channel_id=c and attachment_send_id=token)<>1 then raise exception 'duplicate count'; end if;
  if not exists(select 1 from public.messages where id=first_id and attachment_send_id=token and content='Original') then raise exception 'original not recoverable'; end if;
  begin
    insert into public.messages(channel_id,content,attachment_send_id) values(c,'No image',gen_random_uuid());
    raise exception 'token without image accepted';
  exception when check_violation then null; end;
  begin
    update public.messages set attachment_send_id=gen_random_uuid() where id=first_id;
    raise exception 'token mutable';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',b,'aal','aal1')::text,true);
  set local role authenticated;
  insert into public.messages(channel_id,content,attachment_path,attachment_send_id)
    values(c,'Other user',b||'/first.jpg',token);
  if (select count(*) from public.messages where author_id=b and channel_id=c and attachment_send_id=token)<>1 then raise exception 'token not scoped by author'; end if;
  reset role;
end;
$test$;
rollback;