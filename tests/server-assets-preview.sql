begin;
do $test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); s uuid:=gen_random_uuid();
  icon text:=s||'/'||a||'/'||gen_random_uuid()||'-icon.png';
  banner text:=s||'/'||a||'/'||gen_random_uuid()||'-banner.webp';
begin
  insert into auth.users(id) values(a),(b);
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',a,'aal','aal1')::text,true);
  insert into public.servers(id,name,owner_id) values(s,'Teste',a);
  insert into public.server_members(server_id,user_id,role) values(s,a,'owner'),(s,b,'member');
  set local role authenticated;
  insert into storage.objects(bucket_id,name) values('server-assets',icon),('server-assets',banner);
  perform public.set_initial_server_icon(s,icon);
  perform public.update_server_profile(s,'Teste','',false,icon,banner,'#123456','#abcdef','#fedcba','{}','{}');
  reset role;
  if not exists(select from public.servers where id=s and icon_path=icon and banner_path=banner) then raise exception 'profile'; end if;
  insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at)
    values(gen_random_uuid(),a,'totp','verified',now(),now());
  set local role authenticated;
  begin
    insert into storage.objects(bucket_id,name) values('server-assets',icon||'.blocked');
    raise exception 'MFA bypass';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',a,'aal','aal2')::text,true);
  insert into storage.objects(bucket_id,name) values('server-assets',icon||'.allowed');
  reset role;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',b,'aal','aal1')::text,true);
  set local role authenticated;
  begin
    insert into storage.objects(bucket_id,name) values('server-assets',s||'/'||b||'/bad.png');
    raise exception 'member upload';
  exception when insufficient_privilege then null; end;
  reset role;
end;
$test$;
rollback;
