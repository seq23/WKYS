-- P4 final negotiated amendment fixture, using the existing synthetic payment/assignment setup. Synthetic Stripe/SignWell evidence only; never run against live data. Always rollback.
begin;
update public.spry_commercial_settings set fulfillment_access_enabled=true where id;
do $$
declare amendment_id uuid; work_id uuid; k text; partner uuid:=gen_random_uuid(); next_comp bigint; deposit_before bigint; draft_data jsonb; owner_id uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid(); rid uuid:=gen_random_uuid(); oid uuid; aid uuid; mid uuid; sid uuid; h text; result jsonb; signature_id uuid:=gen_random_uuid(); document_id uuid:=gen_random_uuid(); wid uuid; agency uuid:=gen_random_uuid(); pid uuid; sess text:='cs_live_'||replace(gen_random_uuid()::text,'-',''); intent text:='pi_'||replace(gen_random_uuid()::text,'-',''); evt text:='evt_'||replace(gen_random_uuid()::text,'-',''); evt2 text:='evt_'||replace(gen_random_uuid()::text,'-',''); packet jsonb; mb integer; pct integer; comp bigint; d date:=(now() at time zone 'UTC')::date; m text:='Synthetic master services agreement fixture only; no real legal effect.'; s text:='Synthetic private engagement statement of work fixture only; no real legal effect.'; scope jsonb:='{"deliverables":"Implement approved synthetic workflow for Synthetic Company and documented outputs.","dependencies":"Customer supplies approved synthetic inputs and test environment.","milestones":"First test, reviewed deliverable and handover after acceptance.","acceptance":"All documented synthetic tests pass and evidence is reviewed.","exclusions":"No unapproved subscriptions, work or external access.","handover":"Supply reproducible configuration and operator instructions."}';
begin
 if has_function_privilege('anon','public.spry_p4_authorize_partnership_order(uuid,text,uuid,text,text,uuid,uuid)','EXECUTE') or has_function_privilege('authenticated','public.spry_p4_reserve_partnership_signature(uuid,uuid,text,uuid,integer)','EXECUTE') then raise exception 'Private RPC exposed';end if;
 insert into auth.users(id,email,email_confirmed_at) values(owner_id,owner_id||'@example.invalid',now()),(buyer,buyer||'@example.invalid',now()),(stranger,stranger||'@example.invalid',now()),(partner,partner||'@example.invalid',now());
 insert into public.spry_founders(user_id) values(owner_id);
 update public.spry_commercial_settings set checkout_terms_required=true,p4_partnership_checkout_enabled=false,p4_structured_packet_enabled=true,p4_delivery_closeout_enabled=true,p4_amendments_enabled=true,p4_private_code_required=false where id;
 insert into public.spry_agreement_templates(kind,version,body,body_hash,published_by,counsel_reference) values('customer-msa',coalesce((select max(version) from public.spry_agreement_templates where kind='customer-msa'),0)+1,m,encode(sha256(convert_to(m,'UTF8')),'hex'),owner_id,'Synthetic fixture only') returning id into mid;
 insert into public.spry_agreement_templates(kind,version,body,body_hash,published_by,counsel_reference) values('private-engagement-sow',coalesce((select max(version) from public.spry_agreement_templates where kind='private-engagement-sow'),0)+1,s,encode(sha256(convert_to(s,'UTF8')),'hex'),owner_id,'Synthetic fixture only') returning id into sid;
 insert into public.spry_corporate_requests(id,user_id,email,company,offer,scope,purchase_role,objective,no_purchase_ack,privacy_ack,status,revision) values(rid,buyer,buyer||'@example.invalid','Synthetic Company','partnership','business','authorized_signer','Synthetic requirements only for isolated verification.',true,true,'approved_for_discussion',2);
 insert into public.spry_corporate_request_reviews(request_id,actor,previous_status,new_status,previous_revision,next_revision,note) values(rid,owner_id,'in_review','approved_for_discussion',1,2,'Founder-attested discovery call completed '||d::text||'. Scope review only; no quote, agreement, charge or fulfillment authorization. Synthetic review.');
 h:=public.spry_p4_issue_partnership_quote(rid,2,3000000,0,scope,d+7,owner_id);
 begin perform public.spry_p4_authorize_partnership_order(rid,h,buyer,buyer||'@example.invalid','Synthetic Signer',mid,sid);raise exception using errcode='Z0001',message='Unrequested agreement authorized';exception when raise_exception then null;end;
 if not public.spry_p4_respond_partnership_quote(rid,h,buyer,buyer||'@example.invalid','request_agreement') then raise exception 'Response failed';end if;
 begin perform public.spry_p4_authorize_partnership_order(rid,h,stranger,stranger||'@example.invalid','Stranger',mid,sid);raise exception using errcode='Z0001',message='Cross-tenant authorization';exception when raise_exception then null;end;
 oid:=public.spry_p4_authorize_partnership_order(rid,h,buyer,buyer||'@example.invalid','Synthetic Signer',mid,sid);
 if oid is null or oid is distinct from public.spry_p4_authorize_partnership_order(rid,h,buyer,buyer||'@example.invalid','Synthetic Signer',mid,sid) then raise exception 'Idempotency failed';end if;
 select id into aid from public.spry_agreement_acceptances where order_id=oid and template_id=sid and actor=buyer and proposal_snapshot::jsonb->>'quote_hash'=h and proposal_snapshot::jsonb->'scope'=scope;
 if aid is null or not exists(select 1 from public.spry_orders where id=oid and p4_partnership_request_id=rid and amount=3000000 and status='pending' and stripe_session is null and blueprint_credit_order_id is null) then raise exception 'Exact pending order missing';end if;
 begin update public.spry_orders set status='paid' where id=oid;raise exception using errcode='Z0001',message='Payment bypass';exception when raise_exception then null;end;
 begin update public.spry_orders set stripe_session='cs_live_synthetic' where id=oid;raise exception using errcode='Z0001',message='Checkout bypass';exception when raise_exception then null;end;
 begin update public.spry_agreement_acceptances set proposal_snapshot='{}' where id=aid;raise exception using errcode='Z0001',message='Acceptance mutation';exception when raise_exception then null;end;
 begin perform public.spry_p4_withdraw_partnership_quote(rid,h,owner_id);raise exception using errcode='Z0001',message='Bound quote withdrawal';exception when raise_exception then null;end;
 if public.spry_implementation_signature_ready(oid) then raise exception 'Custom order incorrectly payment-ready';end if;
 -- Exercise a completed signature using synthetic evidence, not a real provider call.
 insert into public.spry_external_signatures(id,order_id,contact_id,kind,template_id,signer_name,signer_email,provider_document_id,state,created_by,acceptance_id,source_sha256,archive_sha256,archive_bytes,archive_path,verified_at,provider_snapshot)
 select signature_id,o.id,o.contact_id,'implementation',sid,'Synthetic Signer',buyer||'@example.invalid',document_id,'completed',buyer,aid,repeat('a',64),repeat('b',64),150,'signwell/'||signature_id::text||'/'||document_id::text||'.pdf',now(),jsonb_build_object('test_mode',false,'id',document_id,'status','completed','metadata',jsonb_build_object('wkys_order',oid,'wkys_acceptance',aid,'wkys_source_sha256',repeat('a',64))) from public.spry_orders o where o.id=oid;
 if not public.spry_p4_partnership_signature_ready(oid) then raise exception 'Exact signed Partnership not ready';end if;
 begin perform public.spry_prepare_signed_checkout(oid);raise exception using errcode='Z0001',message='Disabled checkout accepted';exception when raise_exception then null;end;
 update public.spry_commercial_settings set p4_partnership_checkout_enabled=true where id;
 result:=public.spry_prepare_signed_checkout(oid);if result->>'signed_checkout_attempt_at' is null then raise exception 'Attempt not reserved';end if;
 begin perform public.spry_apply_p0_checkout_event(oid,sess,3000000,buyer||'@example.invalid',intent,evt);raise exception using errcode='Z0001',message='Unbound payment accepted';exception when raise_exception then null;end;
 begin update public.spry_orders set stripe_session='cs_test_synthetic' where id=oid;raise exception using errcode='Z0001',message='Test session accepted';exception when raise_exception then null;end;
 update public.spry_orders set stripe_session=sess where id=oid;
 begin perform public.spry_apply_p0_checkout_event(oid,sess,2999999,buyer||'@example.invalid',intent,evt);raise exception using errcode='Z0001',message='Wrong amount accepted';exception when raise_exception then null;end;
 begin perform public.spry_apply_p0_checkout_event(oid,sess,3000000,stranger||'@example.invalid',intent,evt);raise exception using errcode='Z0001',message='Wrong payer accepted';exception when raise_exception then null;end;
 begin perform public.spry_apply_payment(oid,sess,3000000,buyer||'@example.invalid');raise exception using errcode='Z0001',message='Legacy activation bypass';exception when raise_exception then null;end;
 -- Closing new checkout must not strand previously bound successful payments.
 update public.spry_commercial_settings set p4_partnership_checkout_enabled=false where id;
 result:=public.spry_apply_p0_checkout_event(oid,sess,3000000,buyer||'@example.invalid',intent,evt);wid:=(result->>'workspace')::uuid;
 if result->>'state' is distinct from 'applied' or wid is null or not exists(select 1 from public.spry_memberships where client_id=wid and user_id=buyer) or exists(select 1 from public.spry_memberships where client_id=wid and user_id=stranger) then raise exception 'Workspace activation mismatch';end if;
 if result is distinct from public.spry_apply_p0_checkout_event(oid,sess,3000000,buyer||'@example.invalid',intent,evt) or result is distinct from public.spry_apply_p0_checkout_event(oid,sess,3000000,buyer||'@example.invalid',intent,evt2) then raise exception 'Replay created a different workspace';end if;
 begin perform public.spry_apply_p0_checkout_event(oid,sess,3000000,buyer||'@example.invalid','pi_wrong',evt2);raise exception using errcode='Z0001',message='Receipt conflict accepted';exception when raise_exception then null;end;
 update public.spry_commercial_settings set p4_partnership_checkout_enabled=true where id;
 if spry_private.wl_p4_paid(oid,wid) then raise exception 'Unreconciled payment permitted assignment';end if;
 if not public.spry_observe_payment_versioned(oid,intent,3000000,0,90000,'none',null,0) then raise exception 'Observation failed';end if;
 if not spry_private.wl_p4_paid(oid,wid) then raise exception 'Verified order not assignable';end if;
 packet:=spry_private.p4_order_packet(oid,wid);
 if packet->>'ready' is distinct from 'true' or packet->>'brief' ilike '%Synthetic Company%' or packet->>'brief' ilike '%@example.invalid%' or packet->>'brief' ilike '%3000000%' or packet->>'brief' ilike '%master services agreement fixture%' or packet->>'brief' not ilike '%workflow%' then raise exception 'Masked scope incomplete or private agreement leaked';end if;
 select margin_bps into mb from public.spry_blueprint_policy_versions order by version desc limit 1; pct:=greatest(1,least(2500,10000-mb));comp:=round(3000000::numeric*pct/10000)::bigint;
 insert into public.spry_wl_agencies(id,name,compensation_mode,compensation_value,deposit_bps) values(agency,'Synthetic agency','percent',pct,2000);
 perform set_config('request.jwt.claim.sub',owner_id::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'email',owner_id||'@example.invalid','aal','aal2','role','authenticated')::text,true);
 result:=public.spry_wl_action('project_create',jsonb_build_object('client_id',wid,'implementation_order_id',oid,'agency_id',agency,'alias','Ignored','brief','Ignored raw text','other_cost_cents',0,'cost_reviewed',true,'compensation_mode','default','due',current_date+10,'packet_confirmed',true,'packet_sha256',packet->>'sha256'));
 pid:=(result->>'id')::uuid;
 if not exists(select 1 from public.spry_wl_projects where id=pid and implementation_order_id=oid and p4_gross_cents=3000000 and wholesale_cents=comp and p4_deposit_cents=round(comp::numeric*2000/10000)::bigint and brief=packet->>'brief') then raise exception 'Custom job terms not bound to actual negotiated amount';end if;
 begin perform public.spry_wl_action('project_create',jsonb_build_object('client_id',wid,'implementation_order_id',oid,'agency_id',agency,'other_cost_cents',0,'cost_reviewed',true,'compensation_mode','default','due',current_date+10,'packet_confirmed',true,'packet_sha256',packet->>'sha256'));raise exception using errcode='Z0001',message='Duplicate project accepted';exception when unique_violation then null;end;
 -- Prepare the exact original issued and accepted work order and eight agency agreements.
 if has_function_privilege('anon','public.spry_wl_action(text,jsonb)','EXECUTE') or has_function_privilege('authenticated','spry_private.wl_action_before_negotiated_amendments(text,jsonb)','EXECUTE') then raise exception 'Amendment bypass exposed'; end if;
 insert into public.spry_wl_members(agency_id,user_id,role,active) values(agency,partner,'admin',true);
 foreach k in array array['agency-msa','agency-nda','agency-noncircumvention','agency-ip','agency-dpa','agency-security','agency-subcontract','agency-deletion'] loop
  insert into public.spry_wl_contracts(agency_id,kind,version,title,body,state,issued_at) values(agency,k,1,k,repeat('Synthetic agreement fixture. ',8),'issued',now()) returning id into work_id;
  insert into public.spry_wl_acceptances(contract_id,user_id,signer) values(work_id,partner,'Synthetic Partner');
 end loop;
 result:=public.spry_wl_action('contract_create',jsonb_build_object('project_id',pid,'agency_id',agency,'kind','agency-work-order','version',1,'title','Synthetic work order','body',repeat('Synthetic agreement fixture. ',8)));
 work_id:=(result->>'id')::uuid;
 perform public.spry_wl_action('contract_issue',jsonb_build_object('id',work_id,'legal_reviewed',true));
 perform public.spry_wl_action('project_state',jsonb_build_object('project_id',pid,'state','offered'));
 perform set_config('request.jwt.claim.sub',partner::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',partner,'email',partner||'@example.invalid','aal','aal2','role','authenticated')::text,true);
 perform public.spry_wl_action('contract_accept',jsonb_build_object('id',work_id,'agree',true,'signer','Synthetic Partner'));
 perform public.spry_wl_action('work_response',jsonb_build_object('project_id',pid,'state','accepted'));
 select p4_deposit_cents into deposit_before from public.spry_wl_projects where id=pid;
 if deposit_before>0 then
  result:=public.spry_wl_action('item_create',jsonb_build_object('project_id',pid,'kind','invoice','title','Deposit invoice','body','Synthetic invoice','amount_cents',deposit_before,'invoice_stage','deposit'));
  work_id:=(result->>'id')::uuid;
 end if;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'email',owner_id||'@example.invalid','aal','aal2','role','authenticated')::text,true);
 if deposit_before>0 then
  perform public.spry_wl_action('item_state',jsonb_build_object('id',work_id,'state','approved'));
  perform public.spry_wl_action('item_state',jsonb_build_object('id',work_id,'state','paid','externally_paid',true,'payment_reference','synthetic-'||gen_random_uuid()::text));
 end if;
 next_comp:=comp-1; if next_comp<=deposit_before then raise exception 'Fixture requires remaining compensation'; end if;
 draft_data:=jsonb_build_object('project_id',pid,'compensation_cents',next_comp,'due',current_date+12,'scope','Clarify workflow testing for Synthetic Company using documented synthetic inputs and outputs.','cost_reviewed',true,'within_customer_scope',true,'no_payment_in_progress',true);
 begin perform public.spry_wl_action('work_amendment_create',draft_data||jsonb_build_object('compensation_cents',3000000));raise exception using errcode='Z0001',message='Over-budget amendment accepted';exception when raise_exception then null;end;
 result:=public.spry_wl_action('work_amendment_create',draft_data);amendment_id:=(result->>'id')::uuid;
 if not exists(select 1 from public.spry_wl_projects where id=pid and wholesale_cents=comp and p4_deposit_cents=deposit_before) then raise exception 'Unsigned amendment changed commitment';end if;
 perform public.spry_wl_action('work_amendment_withdraw',jsonb_build_object('id',amendment_id));
 result:=public.spry_wl_action('work_amendment_create',draft_data);amendment_id:=(result->>'id')::uuid;
 perform public.spry_wl_action('contract_issue',jsonb_build_object('id',amendment_id,'legal_reviewed',true,'scope_confirmed',true));
 if spry_private.wl_agreements(agency,pid) then raise exception 'Pending addendum did not pause work';end if;
 perform set_config('request.jwt.claim.sub',stranger::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',stranger,'email',stranger||'@example.invalid','aal','aal2','role','authenticated')::text,true);
 begin perform public.spry_wl_action('contract_accept',jsonb_build_object('id',amendment_id,'agree',true,'signer','Stranger'));raise exception using errcode='Z0001',message='Wrong agency accepted addendum';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',partner::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',partner,'email',partner||'@example.invalid','aal','aal2','role','authenticated')::text,true);
 result:=public.spry_wl_action('contract_accept',jsonb_build_object('id',amendment_id,'agree',true,'signer','Synthetic Partner'));
 if not exists(select 1 from public.spry_wl_projects where id=pid and wholesale_cents=next_comp and p4_deposit_cents=deposit_before and due=current_date+12 and brief like '%Accepted work-order addendum:%' and brief not ilike '%Synthetic Company%') then raise exception 'Accepted addendum failed atomic application or masking';end if;
 if result is distinct from public.spry_wl_action('contract_accept',jsonb_build_object('id',amendment_id,'agree',true,'signer','Synthetic Partner')) then raise exception 'Amendment replay mismatch';end if;
 if deposit_before>0 and not exists(select 1 from public.spry_wl_items where id=work_id and state='paid' and amount_cents=deposit_before) then raise exception 'Paid deposit altered';end if;
 perform public.spry_observe_payment(oid,intent,3000000,1,90000,'none');
 if spry_private.wl_p4_paid(oid,wid) then raise exception 'Refunded Partnership permitted fulfillment';end if;
end $$;
rollback;
