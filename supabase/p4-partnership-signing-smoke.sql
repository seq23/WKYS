-- Disposable PostgreSQL only. No provider calls, no production data. Always rollback.
begin;
do $$
declare owner_id uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid(); rid uuid:=gen_random_uuid(); oid uuid; aid uuid; mid uuid; sid uuid; h text; result jsonb; d date:=(now() at time zone 'UTC')::date; m text:='Synthetic master services agreement fixture only; no real legal effect.'; s text:='Synthetic private engagement statement of work fixture only; no real legal effect.'; scope jsonb:='{"deliverables":"Implement approved synthetic workflow and documented outputs.","dependencies":"Customer supplies approved synthetic inputs and test environment.","milestones":"First test, reviewed deliverable and handover after acceptance.","acceptance":"All documented synthetic tests pass and evidence is reviewed.","exclusions":"No unapproved subscriptions, work or external access.","handover":"Supply reproducible configuration and operator instructions."}';
begin
 if has_function_privilege('anon','public.spry_p4_authorize_partnership_order(uuid,text,uuid,text,text,uuid,uuid)','EXECUTE') or has_function_privilege('authenticated','public.spry_p4_reserve_partnership_signature(uuid,uuid,text,uuid,integer)','EXECUTE') then raise exception 'Private RPC exposed';end if;
 insert into auth.users(id,email,email_confirmed_at) values(owner_id,owner_id||'@example.invalid',now()),(buyer,buyer||'@example.invalid',now()),(stranger,stranger||'@example.invalid',now());
 insert into public.spry_founders(user_id) values(owner_id);
 update public.spry_commercial_settings set checkout_terms_required=true where id;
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
 -- A synthetic source hash exercises the shared reservation only, never a provider signature.
 if (select count(*) from public.spry_external_signatures where created_at>now()-interval '24 hours')<20 then
 result:=public.spry_p4_reserve_partnership_signature(oid,aid,repeat('a',64),buyer,20);
 if result->>'claimed' is distinct from 'true' then raise exception 'Reservation failed';end if;
 result:=public.spry_p4_reserve_partnership_signature(oid,aid,repeat('a',64),buyer,20);
 if result->>'claimed' is distinct from 'false' then raise exception 'Duplicate reservation';end if;
 begin perform public.spry_p4_reserve_partnership_signature(oid,aid,repeat('b',64),buyer,20);raise exception using errcode='Z0001',message='Changed source accepted';exception when raise_exception then null;end;
 end if;
end $$;
rollback;
