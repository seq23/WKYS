-- Disposable Auth-compatible database only; never real users or providers.
begin;
do $$
declare
 f_u uuid:=gen_random_uuid();
 s_u uuid:=gen_random_uuid();
 b_u uuid:=gen_random_uuid();
 c_id uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email,email_confirmed_at) values
  (f_u,f_u||'@example.invalid',now()),
  (s_u,s_u||'@example.invalid',now()),
  (b_u,b_u||'@example.invalid',now());
 insert into public.spry_founders(user_id) values(f_u);
 insert into public.spry_clients(id,name,service_tier) values(c_id,'Synthetic customer','assessment');
 insert into public.spry_memberships(client_id,user_id) values(c_id,b_u);
 update public.spry_commercial_settings set p4_private_code_required=true,p4_founder_email=f_u||'@example.invalid' where id;

 if not public.spry_p4_code_email_allowed(f_u||'@example.invalid','founder') then
  raise exception 'Founder must be allowed on founder role';
 end if;
 if not public.spry_p4_code_email_allowed(f_u||'@example.invalid','agency') then
  raise exception 'Founder must be allowed on /fulfillment (agency role)';
 end if;
 if public.spry_p4_code_email_allowed(s_u||'@example.invalid','agency') then
  raise exception 'Stranger must be rejected on /fulfillment';
 end if;
 if public.spry_p4_code_email_allowed(b_u||'@example.invalid','agency') then
  raise exception 'Customer must be rejected on /fulfillment';
 end if;
end $$;
rollback;
