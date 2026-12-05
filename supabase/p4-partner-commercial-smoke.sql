-- Disposable rollback fixture; no provider calls or real payments.
begin;
update public.spry_commercial_settings set fulfillment_access_enabled=true where id;
do $$
declare a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); r public.spry_wl_projects; x jsonb; begin
 if has_function_privilege('anon','public.spry_wl_action(text,jsonb)','EXECUTE') or has_function_privilege('authenticated','spry_private.wl_p4_paid(uuid,uuid)','EXECUTE') then raise exception 'P4 access boundary';end if;
 insert into auth.users(id,email) values(u,u||'@example.invalid');
 insert into public.spry_clients(id,name,service_tier) values(c,'Synthetic private customer','implementation');
 insert into public.spry_wl_agencies(id,name,compensation_mode,compensation_value,deposit_bps) values(a,'Synthetic partner','percent',2500,2000);
 insert into public.spry_wl_members(agency_id,user_id,role) values(a,u,'admin');
 insert into public.spry_wl_projects(id,client_id,agency_id,alias,brief,wholesale_cents,due,p4_deposit_cents,p4_gross_cents,p4_other_cost_cents,p4_margin_bps) values(p,c,a,'Masked','Synthetic work',250000,current_date,50000,1000000,50000,6500) returning * into r;
 if strpos(spry_private.wl_p4_terms(r),'deposit cents 50000 | final cents 200000')=0 or strpos(spry_private.wl_p4_terms(r),'1000000')>0 then raise exception 'Incorrect terms or retail price disclosed';end if;
 if spry_private.wl_p4_paid(gen_random_uuid(),c) then raise exception 'Unverified payment allowed';end if;
 begin update public.spry_wl_agencies set compensation_value=10001 where id=a; raise exception using errcode='Z0001',message='Invalid percentage accepted'; exception when check_violation then null;end;
 insert into public.spry_wl_items(project_id,kind,title,amount_cents,actor,p4_invoice_stage) values(p,'invoice','Deposit',50000,u,'deposit');
 begin insert into public.spry_wl_items(project_id,kind,title,amount_cents,actor,p4_invoice_stage) values(p,'invoice','Duplicate',50000,u,'deposit'); raise exception using errcode='Z0001',message='Duplicate deposit accepted'; exception when unique_violation then null;end;
 perform set_config('request.jwt.claim.sub',u::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 begin perform public.spry_wl_action('agency_terms',jsonb_build_object('agency_id',a,'compensation_mode','fixed','compensation_value',1,'deposit_bps',0));raise exception using errcode='Z0001',message='Partner modified standing terms';exception when insufficient_privilege then null;end;
 x:=public.spry_wl_action('list','{}'); if x ? 'economics' or x->'agencies'->0 ? 'compensation_value' then raise exception 'Founder economics leaked';end if;
end $$;
rollback;
