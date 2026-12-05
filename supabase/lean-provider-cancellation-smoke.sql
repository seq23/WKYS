-- B6.1 synthetic rollback-only fixture; isolated database only. No provider calls.
begin;
do $$
declare u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); w uuid; other_w uuid; c uuid; o uuid; t uuid; a uuid;
 em text:=u::text||'@example.invalid'; suffix text:=replace(u::text,'-','');
 sid uuid:=gen_random_uuid(); doc uuid:=gen_random_uuid(); fixture_body text:=repeat('Synthetic nonbinding agreement fixture. ',3);
 session_id text:='cs_live_'||suffix; intent text:='pi_'||suffix; event_id text:='evt_'||suffix;
 rejected boolean:=false; blueprint uuid; result jsonb; replay jsonb; ref text:='Synthetic approved external disposition fixture only';
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values(u,'authenticated','authenticated',em,now(),now(),now()),(v,'authenticated','authenticated',v::text||'@example.invalid',now(),now(),now());
 insert into public.spry_founders(user_id) values(v);
 update public.spry_commercial_settings set founder_mfa_required=true where id;
 insert into public.spry_clients(name,service_tier) values('Synthetic B61 buyer','assessment') returning id into w;
 insert into public.spry_clients(name,service_tier) values('Synthetic B61 other','implementation') returning id into other_w;
 insert into public.spry_memberships(client_id,user_id) values(w,u),(other_w,v);
 insert into public.spry_systems(client_id,title,status) values(w,'Synthetic system','planned'),(other_w,'Other system','planned');
 insert into public.spry_contacts(email,name,source,client_id) values(em,'Synthetic B61 buyer','fixture',w) returning id into c;
 insert into public.spry_orders(contact_id,kind,amount,status,paid_at) values(c,'assessment',150000,'paid',now()) returning id into blueprint;
 insert into public.spry_assessments(client_id,status,proposal_approved,proposal,revision) values(w,'published',true,'Synthetic approved scope',1);
 -- Only enable the template inside this rollback-only fixture. Do not start workers.
 update public.spry_launch_settings set started_at=now()-interval '1 minute' where id;
 update public.spry_campaign_templates set enabled=true where kind='implementation_welcome';
 o:=public.spry_upgrade_order(c,1,u);
 insert into public.spry_agreement_templates(kind,version,body,body_hash,published_by,counsel_reference)
 select 'implementation',coalesce(max(version),0)+1,fixture_body,encode(sha256(convert_to(fixture_body,'UTF8')),'hex'),u,'SYNTHETIC ROLLBACK ONLY' from public.spry_agreement_templates where kind='implementation' returning id into t;
 if not public.spry_accept_agreement(o,t,u,'Synthetic buyer',em,'Synthetic approved scope') then raise exception 'acceptance failed'; end if;
 select id into a from public.spry_agreement_acceptances where order_id=o;
 insert into public.spry_external_signatures(id,order_id,contact_id,kind,template_id,signer_name,signer_email,state,created_by,acceptance_id,source_sha256,provider_document_id,verified_at,archive_path,archive_sha256,archive_bytes,provider_snapshot)
 values(sid,o,c,'implementation',t,'Synthetic buyer',em,'completed',u,a,repeat('a',64),doc,now(),'signwell/'||sid::text||'/'||doc::text||'.pdf',repeat('b',64),150,jsonb_build_object('id',doc,'status','completed','test_mode',false,'metadata',jsonb_build_object('wkys_order',o,'wkys_acceptance',a,'wkys_source_sha256',repeat('a',64))));
 perform public.spry_prepare_signed_checkout(o);
 if (select service_tier from public.spry_clients where id=w)<>'assessment' then raise exception 'signed-only upgraded tier'; end if;
 if exists(select 1 from public.spry_lifecycle_eligible where contact_id=c and kind='implementation_welcome') then raise exception 'signed-only customer eligible for paid welcome'; end if;
 -- Unauthorized actors must not finalize even with otherwise valid evidence.
 rejected:=false;
 begin perform public.spry_finalize_implementation_cancellation(o,u,sid,'completed',null,0,ref,'never_attempted'); exception when raise_exception then if sqlerrm<>'founder approval required' then raise; end if; rejected:=true; end;
 if not rejected then raise exception 'non-founder cancellation accepted'; end if;
 -- Ambiguous unbound provider attempts cannot be finalized.
 rejected:=false;
 begin perform public.spry_finalize_implementation_cancellation(o,v,sid,'completed',null,0,ref,'never_attempted'); exception when raise_exception then if sqlerrm<>'checkout evidence incomplete' then raise; end if; rejected:=true; end;
 if not rejected then raise exception 'unbound checkout canceled'; end if;
 update public.spry_orders set stripe_session=session_id where id=o;
 rejected:=false;
 begin perform public.spry_finalize_implementation_cancellation(o,v,sid,'completed',session_id,99,ref,'expired_unpaid_no_intent'); exception when raise_exception then if sqlerrm<>'order changed or payment requires reconciliation' then raise; end if; rejected:=true; end;
 if not rejected then raise exception 'stale event version accepted'; end if;
 rejected:=false;
 begin update public.spry_orders set status='canceled' where id=o; exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'direct status mutation bypassed reconciliation'; end if;
 -- Simulate the verified expiry receipt which can race with founder reconciliation.
 perform public.spry_record_payment_exception(event_id||'Expired','checkout.session.expired',session_id,null,o);
 result:=public.spry_finalize_implementation_cancellation(o,v,sid,'completed',session_id,(select payment_event_version from public.spry_orders where id=o),ref,'expired_unpaid_no_intent');
 if result is distinct from jsonb_build_object('state','canceled','order_canceled',true,'credit_released',false) then raise exception 'invalid cancellation receipt'; end if;
 replay:=public.spry_finalize_implementation_cancellation(o,v,sid,'completed',session_id,(select payment_event_version from public.spry_orders where id=o),ref,'expired_unpaid_no_intent');
 if result is distinct from replay or (select count(*) from public.spry_implementation_cancellations where order_id=o)<>1 or (select count(*) from public.spry_funnel_audit where target=o and action='implementation_provider_cancellation_finalized')<>1 then raise exception 'cancellation replay changed receipt'; end if;
 if not exists(select 1 from public.spry_orders where id=o and status='canceled' and provider_canceled_at is not null and blueprint_credit_order_id=blueprint and stripe_session=session_id and signed_checkout_attempt_at is not null and paid_at is null) then raise exception 'order or credit evidence lost'; end if;
 rejected:=false;
 begin insert into public.spry_orders(contact_id,kind,amount,proposal_revision) values(c,'implementation',850000,1); exception when unique_violation then rejected:=true; end;
 if not rejected then raise exception 'provider-canceled credit reused'; end if;
 rejected:=false;
 begin perform public.spry_prepare_signed_checkout(o); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'canceled checkout reopened'; end if;
 result:=public.spry_apply_checkout_event(o,session_id,850000,em,intent,event_id);
 if result is distinct from jsonb_build_object('state','held','reason','canceled_order') then raise exception 'late payment not held'; end if;
 replay:=public.spry_apply_checkout_event(o,session_id,850000,em,intent,event_id);
 if result is distinct from replay or not exists(select 1 from public.spry_payment_exceptions e where e.event_id=(select r.event_id from public.spry_checkout_event_receipts r where r.order_id=o limit 1) and e.event_type='checkout.canceled_paid_hold') then raise exception 'late receipt missing or changed'; end if;
 rejected:=false;
 begin perform public.spry_review_payment_exception(event_id,'suspended','Synthetic review',v); exception when raise_exception then if sqlerrm<>'canceled order cannot suspend another workspace' then raise; end if; rejected:=true; end;
 if not rejected or (select service_tier from public.spry_clients where id=w)<>'assessment' then raise exception 'late payment altered workspace'; end if;
 if exists(select 1 from public.spry_lifecycle_eligible where contact_id=c and kind='implementation_welcome') then raise exception 'canceled order eligible for kickoff'; end if;
end $$;
do $$
declare w uuid; a uuid; sid uuid:=gen_random_uuid(); doc uuid:=gen_random_uuid(); result jsonb; replay jsonb; u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); c uuid; o uuid; t uuid; rejected boolean; ref text:='Synthetic direct contract disposition approval'; em text:=u::text||'@example.invalid';
 session_id text:='cs_live_'||replace(u::text,'-',''); intent text:='pi_'||replace(u::text,'-',''); event_id text:='evt_'||replace(u::text,'-','');
 fixture_body text:='Synthetic nonbinding full-price agreement fixture.'; scope jsonb:='{"deliverables":"Synthetic reviewed deliverables","dependencies":"Synthetic reviewed dependencies","milestones":"Synthetic reviewed milestones","acceptance":"Synthetic reviewed acceptance","exclusions":"Synthetic reviewed exclusions","handover":"Synthetic reviewed handover"}';
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values(u,'authenticated','authenticated',em,now(),now(),now()),(v,'authenticated','authenticated',v::text||'@example.invalid',now(),now(),now());
 insert into public.spry_founders(user_id) values(v);
 update public.spry_commercial_settings set founder_mfa_required=true where id;
 insert into public.spry_contacts(email,name,source) values(em,'Synthetic direct buyer','fixture') returning id into c;
 insert into public.spry_direct_transformations(contact_id,owner_id,intake,scope,approved_by,approved_at) values(c,u,'{}',scope,v,now());
 insert into public.spry_agreement_templates(kind,version,body,body_hash,published_by,counsel_reference)
 select 'implementation',coalesce(max(version),0)+1,fixture_body,encode(sha256(convert_to(fixture_body,'UTF8')),'hex'),v,'SYNTHETIC ROLLBACK ONLY' from public.spry_agreement_templates where kind='implementation' returning id into t;
 rejected:=false;
 begin perform public.spry_authorize_direct_order(v,em,1,t); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'wrong owner accepted'; end if;
 rejected:=false;
 begin perform public.spry_authorize_direct_order(u,em,2,t); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'wrong revision accepted'; end if;
 o:=public.spry_authorize_direct_order(u,em,1,t);
 if o is distinct from public.spry_authorize_direct_order(u,em,1,t) then raise exception 'non-idempotent order'; end if;
 if not exists(select 1 from public.spry_orders where id=o and contact_id=c and amount=1000000 and status='pending' and blueprint_credit_order_id is null and proposal_revision=1) then raise exception 'invalid order'; end if;
 if not exists(select 1 from public.spry_agreement_acceptances where order_id=o and actor=u and template_id=t and proposal_snapshot=scope::text) then raise exception 'invalid acceptance'; end if;
 if (select client_id from public.spry_contacts where id=c) is not null then raise exception 'unpaid workspace created'; end if;
 rejected:=false;
 begin perform public.spry_prepare_signed_checkout(o); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'unsigned checkout allowed'; end if;
 rejected:=false;
 begin update public.spry_direct_transformations set scope='{}' where contact_id=c; exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'approved scope changed'; end if;
 -- Enable only in this rollback-only transaction, without running any workers.
 update public.spry_launch_settings set started_at=now()-interval '1 minute' where id;
 update public.spry_campaign_templates set enabled=true where kind in ('implementation_welcome','inquiry_ack','profile_results');
 insert into public.spry_contact_events(id,contact_id,kind) values(gen_random_uuid(),c,'inquiry'),(gen_random_uuid(),c,'profile');
 if not exists(select 1 from public.spry_lifecycle_eligible where contact_id=c and kind='inquiry_ack') then raise exception 'fixture inquiry not eligible'; end if;
 select id into a from public.spry_agreement_acceptances where order_id=o;
 insert into public.spry_external_signatures(id,order_id,contact_id,kind,template_id,signer_name,signer_email,state,created_by,acceptance_id,source_sha256,provider_document_id,verified_at,archive_path,archive_sha256,archive_bytes,provider_snapshot)
 select sid,o,c,'implementation',t,x.signer_name,x.signer_email,'completed',u,a,repeat('a',64),doc,now(),'signwell/'||sid::text||'/'||doc::text||'.pdf',repeat('b',64),150,jsonb_build_object('id',doc,'status','completed','test_mode',false,'metadata',jsonb_build_object('wkys_order',o,'wkys_acceptance',a,'wkys_source_sha256',repeat('a',64))) from public.spry_agreement_acceptances x where x.id=a;

 result:=public.spry_finalize_implementation_cancellation(o,v,sid,'completed',null,0,ref,'never_attempted');
 if result is distinct from jsonb_build_object('state','canceled','order_canceled',true,'credit_released',false) then raise exception 'direct cancellation failed'; end if;
 rejected:=false;
 begin perform public.spry_prepare_signed_checkout(o); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'direct checkout reopened'; end if;
 result:=public.spry_apply_checkout_event(o,session_id,1000000,em,intent,event_id);
 if result is distinct from jsonb_build_object('state','held','reason','canceled_order') then raise exception 'direct late payment not held'; end if;
 replay:=public.spry_apply_checkout_event(o,session_id,1000000,em,intent,event_id);
 if result is distinct from replay then raise exception 'direct late event replay mismatch'; end if;
 if exists(select 1 from public.spry_orders where id=o and (status<>'canceled' or paid_at is not null or blueprint_credit_order_id is not null or stripe_payment_intent is not null)) or (select client_id from public.spry_contacts where id=c) is not null then raise exception 'late payment altered direct order or activated workspace'; end if;
 if exists(select 1 from public.spry_lifecycle_eligible where contact_id=c and kind='implementation_welcome') then raise exception 'canceled direct order eligible for paid welcome'; end if;
end $$;
rollback;
