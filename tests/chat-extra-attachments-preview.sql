begin;
do $test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
  s uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
  first_path text:=a||'/first.jpg'; extras jsonb; msg bigint; legacy bigint;
begin
  insert into auth.users(id) values(a),(b),(outsider);
  insert into public.servers(id,name,owner_id) values(s,'Attachment test',a);
  insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
  insert into public.channels(id,server_id,name,kind) values(c,s,'Attachments','text');
  select jsonb_agg(jsonb_build_object('path',a||'/image-'||i||'.jpg','alt','Image '||i) order by i) into extras from generate_series(1,4) i;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',a,'aal','aal1')::text,true);
  set local role authenticated;
  insert into public.messages(channel_id,content,attachment_path,extra_attachments,attachment_sensitivity)
    values(c,'Five attachments',first_path,extras,'none') returning id into msg;
  insert into public.messages(channel_id,content,attachment_path)
    values(c,'Legacy attachment',a||'/legacy.jpg') returning id into legacy;
  if not exists(select 1 from public.messages where id=msg and jsonb_array_length(extra_attachments)=4) then raise exception 'five not saved'; end if;
  if not exists(select 1 from public.messages where id=legacy and extra_attachments='[]'::jsonb) then raise exception 'legacy broken'; end if;
  begin
    insert into public.messages(channel_id,content,attachment_path,extra_attachments)
      values(c,'Six attachments',a||'/six.jpg',extras||jsonb_build_array(jsonb_build_object('path',a||'/sixth.jpg')));
    raise exception 'six accepted';
  exception when check_violation then if sqlerrm <> 'attachment_limit' then raise; end if; end;
  begin
    insert into public.messages(channel_id,content,attachment_path,extra_attachments)
      values(c,'Foreign path',a||'/foreign.jpg',jsonb_build_array(jsonb_build_object('path',b||'/foreign.jpg')));
    raise exception 'foreign accepted';
  exception when check_violation then if sqlerrm <> 'invalid_attachment_item' then raise; end if; end;
  begin
    insert into public.messages(channel_id,content,attachment_path,extra_attachments)
      values(c,'Duplicate path',first_path,jsonb_build_array(jsonb_build_object('path',first_path)));
    raise exception 'duplicate accepted';
  exception when check_violation then if sqlerrm <> 'invalid_attachment_item' then raise; end if; end;
  begin
    insert into public.messages(channel_id,content,attachment_path,extra_attachments)
      values(c,'Invalid alt',a||'/alt.jpg',jsonb_build_array(jsonb_build_object('path',a||'/long.jpg','alt',repeat('x',301))));
    raise exception 'invalid alt accepted';
  exception when check_violation then if sqlerrm <> 'invalid_attachment_item' then raise; end if; end;
  begin
    update public.messages set extra_attachments='[]'::jsonb where id=msg;
    raise exception 'attachment edit accepted';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',b,'aal','aal1')::text,true);
  set local role authenticated;
  if not private.can_read_attachment(first_path) or not private.can_read_attachment(a||'/image-4.jpg') or not private.can_read_attachment(a||'/legacy.jpg') then raise exception 'member denied'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',outsider,'aal','aal1')::text,true);
  set local role authenticated;
  if private.can_read_attachment(first_path) or private.can_read_attachment(a||'/image-4.jpg') then raise exception 'outsider can read'; end if;
  if exists(select 1 from public.messages where id=msg) then raise exception 'outsider can see message'; end if;
  reset role;
end;
$test$;
rollback;