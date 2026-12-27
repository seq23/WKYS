-- Run through the existing WKYS management API only after the additive migration.
-- All synthetic identities and rows are rolled back; no external provider calls.
begin;
update public.spry_commercial_settings set fulfillment_access_enabled=true where id;
-- The synthetic agencies have no one-time code session, and a configured database hides everything from
-- an agency without one. Off inside this rolled-back transaction only.
update public.spry_commercial_settings set p4_private_code_required=false where id;
do $$ declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); w uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); q uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); k text; x jsonb; begin
 insert into auth.users(id,email) values(u,u||'@example.invalid'),(v,v||'@example.invalid'),(w,w||'@example.invalid');
 insert into public.spry_clients(id,name,service_tier) values(c,'Synthetic customer identity','implementation');
 insert into public.spry_memberships(client_id,user_id) values(c,w);
 insert into public.spry_wl_agencies(id,name) values(a,'Synthetic agency A'),(b,'Synthetic agency B');
 insert into public.spry_wl_members(agency_id,user_id,role) values(a,u,'admin'),(b,v,'admin');
 insert into public.spry_wl_projects(id,client_id,agency_id,alias,brief,wholesale_cents,due,state) values(p,c,a,'Synthetic A','Masked requirements',100,current_date,'accepted'),(q,c,b,'Synthetic B','Other agency',100,current_date,'accepted');
 foreach k in array array['agency-msa','agency-nda','agency-noncircumvention','agency-ip','agency-dpa','agency-security','agency-subcontract','agency-deletion','agency-work-order'] loop
  insert into public.spry_wl_contracts(project_id,agency_id,kind,version,title,body,state) values(case when k='agency-work-order' then p else null end,a,k,1,k,repeat('Synthetic reviewed text. ',10),'issued') returning id into f;
  insert into public.spry_wl_acceptances(contract_id,user_id,signer) values(f,u,'Synthetic signer');
 end loop;
 perform set_config('request.jwt.claim.sub',u::text,true); perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 x:=public.spry_wl_action('list','{}');
 if jsonb_array_length(x->'projects')<>1 or x->'projects'->0->>'id'<>p::text or (x->'projects'->0 ? 'client_id') or x ? 'economics' then raise exception 'Agency scope or masking failed'; end if;
 begin perform public.spry_wl_action('publish',jsonb_build_object('id',f)); raise exception using errcode='Z0001',message='Agency publication accepted'; exception when insufficient_privilege then null; end;
 begin perform public.spry_wl_action('file_begin',jsonb_build_object('project_id',q,'filename','a.txt','mime','text/plain','bytes',5)); raise exception using errcode='Z0001',message='Cross-agency upload accepted'; exception when insufficient_privilege then null; end;
 update public.spry_wl_members set active=false where user_id=u;
 if jsonb_array_length(public.spry_wl_action('list','{}')->'projects')<>0 then raise exception 'Revocation failed'; end if;
 perform set_config('request.jwt.claim.sub',w::text,true); perform set_config('request.jwt.claims',jsonb_build_object('sub',w,'role','authenticated')::text,true);
 x:=public.spry_wl_action('list','{}'); if jsonb_array_length(x->'projects')<>0 or jsonb_array_length(x->'items')<>0 or x ? 'economics' then raise exception 'Customer sees agency records'; end if;
 begin perform public.spry_wl_action('download',jsonb_build_object('id',r,'customer',true)); raise exception using errcode='Z0001',message='Unauthorized download accepted'; exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
do $$ begin
 begin perform 1 from public.spry_wl_projects; raise exception 'Direct project read allowed'; exception when insufficient_privilege then null; end;
 begin perform 1 from public.spry_wl_notifications; raise exception 'Direct notification read allowed'; exception when insufficient_privilege then null; end;
 begin perform public.spry_wl_claim(); raise exception 'Browser claimed notification'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
