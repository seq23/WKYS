-- Isolated rollback fixture; test the DB boundary directly without relying on JS.
begin;
do $$
declare a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); owner_id uuid:=gen_random_uuid(); f uuid; k text; result jsonb; begin
 if has_function_privilege('authenticated','spry_private.wl_action_before_release_hardening(text,jsonb)','EXECUTE') or has_function_privilege('anon','public.spry_wl_action(text,jsonb)','EXECUTE') then raise exception 'Boundary exposed'; end if;
 insert into auth.users(id,email,email_confirmed_at) values(u,u||'@example.invalid',now()),(owner_id,owner_id||'@example.invalid',now());
 insert into public.spry_founders(user_id) values(owner_id);
 insert into public.spry_clients(id,name,service_tier) values(c,'Distinct synthetic client identity','implementation');
 insert into public.spry_wl_agencies(id,name) values(a,'Fixture agency');
 insert into public.spry_wl_members(agency_id,user_id,role) values(a,u,'admin');
 insert into public.spry_wl_projects(id,client_id,agency_id,alias,brief,wholesale_cents,due,state) values(p,c,a,'Masked project','Synthetic scope',100,current_date,'accepted');
 foreach k in array array['agency-msa','agency-nda','agency-noncircumvention','agency-ip','agency-dpa','agency-security','agency-subcontract','agency-deletion','agency-work-order'] loop
  insert into public.spry_wl_contracts(project_id,agency_id,kind,version,title,body,state) values(case when k='agency-work-order' then p else null end,a,k,1,k,repeat('Synthetic reviewed text. ',10),'issued') returning id into f;
  insert into public.spry_wl_acceptances(contract_id,user_id,signer) values(f,u,'Synthetic signer');
 end loop;
 update public.spry_commercial_settings set fulfillment_access_enabled=false,p4_private_code_required=false where id;
 perform set_config('request.jwt.claim.sub',u::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 begin perform public.spry_wl_action('list','{}');raise exception using errcode='Z0001',message='Paused direct RPC allowed';exception when insufficient_privilege then null;end;
 update public.spry_commercial_settings set fulfillment_access_enabled=true where id;
 result:=public.spry_wl_action('list','{}');if not exists(select 1 from jsonb_array_elements(result->'projects') x where x->>'id'=p::text) then raise exception 'Authorized work absent';end if;
 update public.spry_clients set service_tier='suspended' where id=c;
 result:=public.spry_wl_action('list','{}');if exists(select 1 from jsonb_array_elements(result->'projects') x where x->>'id'=p::text) then raise exception 'Suspended project exposed';end if;
 begin perform public.spry_wl_action('file_begin',jsonb_build_object('project_id',p,'filename','fixture.txt','mime','text/plain','bytes',5));raise exception using errcode='Z0001',message='Suspended upload allowed';exception when insufficient_privilege then null;end;
 update public.spry_clients set service_tier='implementation' where id=c;
 if spry_private.wl_known_identity_free(p,'Distinct synthetic client identity') or not spry_private.wl_known_identity_free(p,'Configure approved workflow') then raise exception 'Known identifier check incorrect';end if;
 result:=public.spry_wl_action('file_begin',jsonb_build_object('project_id',p,'filename','fixture.txt','mime','text/plain','bytes',5));f:=(result->>'id')::uuid;
 begin perform public.spry_wl_action('upload_recovery',jsonb_build_object('id',f));raise exception using errcode='Z0001',message='Partner recovery allowed';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated','aal','aal2')::text,true);
 begin perform public.spry_wl_action('upload_recovery',jsonb_build_object('id',f));raise exception using errcode='Z0001',message='Fresh upload recovery allowed';exception when insufficient_privilege then null;end;
 update public.spry_wl_files set created_at=now()-interval '11 minutes' where id=f;
 result:=public.spry_wl_action('upload_recovery',jsonb_build_object('id',f));if result->>'id' is distinct from f::text then raise exception 'Recovery receipt missing';end if;
end $$;
rollback;
