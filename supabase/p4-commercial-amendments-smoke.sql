-- Rollback-only, disposable PostgreSQL fixture. No provider calls.
begin;
update public.spry_commercial_settings set fulfillment_access_enabled=true where id;
do $$ declare a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); k uuid; r public.spry_wl_projects; mb integer; cap bigint; begin
 if has_function_privilege('anon','public.spry_wl_action(text,jsonb)','EXECUTE') or has_function_privilege('authenticated','spry_private.wl_action_before_amendments(text,jsonb)','EXECUTE') then raise exception 'Amendment bypass'; end if;
 insert into auth.users(id,email) values(u,u||'@example.invalid');
 insert into public.spry_clients(id,name,service_tier) values(c,'Synthetic customer','implementation');
 insert into public.spry_wl_agencies(id,name) values(a,'Synthetic agency');
 select margin_bps into mb from public.spry_blueprint_policy_versions order by version desc limit 1;
 if mb is null or mb>=9999 then raise exception 'Fixture requires configured policy'; end if;
 cap:=floor(1000000::numeric*(10000-mb)/10000)::bigint-100;
 insert into public.spry_wl_projects(id,client_id,agency_id,alias,brief,wholesale_cents,due,p4_deposit_cents,p4_gross_cents,p4_other_cost_cents,p4_margin_bps) values(p,c,a,'Masked','Synthetic workflow',100,current_date,20,1000000,0,mb) returning * into r;
 if not spry_private.p4_expense_capacity(r,cap) or spry_private.p4_expense_capacity(r,cap+1) then raise exception 'Expense ceiling boundary incorrect';end if;
 insert into public.spry_wl_contracts(project_id,agency_id,kind,version,title,body,p4_expense_limit_cents) values(p,a,'agency-expense-amendment',1,'Synthetic cap',repeat('Synthetic agreement. ',10),100) returning id into k;
 insert into public.spry_wl_items(project_id,kind,title,amount_cents,actor,p4_expense_contract_id,p4_expense_receipt_ref) values(p,'expense','Synthetic receipt',50,u,k,'synthetic-vendor-001');
 begin insert into public.spry_wl_items(project_id,kind,title,amount_cents,actor,p4_expense_contract_id,p4_expense_receipt_ref) values(p,'expense','Duplicate receipt',50,u,k,'synthetic-vendor-001');raise exception using errcode='Z0001',message='Duplicate receipt accepted';exception when unique_violation then null;end;
 perform set_config('request.jwt.claim.sub',u::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 update public.spry_commercial_settings set p4_amendments_enabled=true,p4_delivery_closeout_enabled=true where id;
 begin perform public.spry_wl_action('expense_authorize',jsonb_build_object('project_id',p,'cap_cents',100,'purpose','Synthetic evidence only','cost_reviewed',true));raise exception using errcode='Z0001',message='Unauthorized expense approval';exception when insufficient_privilege then null;end;
 begin perform public.spry_wl_action('rework_open',jsonb_build_object('project_id',p,'no_payment_in_progress',true,'defect_only',true));raise exception using errcode='Z0001',message='Unauthorized rework';exception when insufficient_privilege then null;end;
end $$;
rollback;
