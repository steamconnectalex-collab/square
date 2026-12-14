begin;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); first_path text:=a||'/first.jpg'; second_path text:=a||'/second.jpg';
begin
  insert into auth.users(id) values(a),(b),(stranger);
  insert into public.friendships(user_a,user_b,requester,status) values(least(a,b),greatest(a,b),a,'accepted');
  insert into public.channels(id,name,kind) values(c,'DM test','dm');
  insert into public.dm_members(channel_id,user_id,state) values(c,a,'active'),(c,b,'active');
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',a,'aal','aal1')::text,true);
  set local role authenticated;
  insert into public.messages(channel_id,content,attachment_path,extra_attachments,attachment_sensitivity)
    values(c,'DM attachments',first_path,jsonb_build_array(jsonb_build_object('path',second_path)),'none');
  if not private.can_read_attachment(second_path) then raise exception 'sender denied'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',b,'aal','aal1')::text,true);
  set local role authenticated;
  if not private.can_read_attachment(first_path) or not private.can_read_attachment(second_path) then raise exception 'recipient denied'; end if;
  reset role;
  update public.dm_members set state='request' where channel_id=c and user_id=b;
  set local role authenticated;
  if private.can_read_attachment(second_path) then raise exception 'pending recipient allowed'; end if;
  reset role;
  update public.dm_members set state='active' where channel_id=c and user_id=b;
  insert into public.blocks(blocker,blocked) values(b,a);
  set local role authenticated;
  if private.can_read_attachment(second_path) then raise exception 'blocked recipient allowed'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',stranger::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',stranger,'aal','aal1')::text,true);
  set local role authenticated;
  if private.can_read_attachment(second_path) then raise exception 'stranger allowed'; end if;
  reset role;
end;
$test$;
rollback;