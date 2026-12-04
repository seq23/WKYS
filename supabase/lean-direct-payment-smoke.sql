-- Isolated staging only; all synthetic records roll back. No provider actions.
begin;
do $$
declare w uuid; a uuid; sid uuid:=gen_random_uuid(); doc uuid:=gen_random_uuid(); result jsonb; replay jsonb; u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); c uuid; o uuid; t uuid; rejected boolean; em text:=u::text||'@example.invalid';
 session_id text:='cs_live_'||replace(u::text,'-',''); intent text:='pi_'||replace(u::text,'-',''); event_id text:='evt_'||replace(u::text,'-','');
 fixture_body text:='Synthetic nonbinding full-price agreement fixture.'; scope jsonb:='{"deliverables":"Synthetic reviewed deliverables","dependencies":"Synthetic reviewed dependencies","milestones":"Synthetic reviewed milestones","acceptance":"Synthetic reviewed acceptance","exclusions":"Synthetic reviewed exclusions","handover":"Synthetic reviewed handover"}';
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values(u,'authenticated','authenticated',em,now(),now(),now()),(v,'authenticated','authenticated',v::text||'@example.invalid',now(),now(),now());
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
 perform public.spry_prepare_signed_checkout(o);
 if exists(select 1 from public.spry_lifecycle_eligible where contact_id=c and kind='implementation_welcome') then raise exception 'unpaid kickoff eligible'; end if;
 rejected:=false;
 begin perform public.spry_apply_checkout_event(o,session_id,850000,em,intent,event_id); exception when raise_exception then if sqlerrm<>'payment mismatch' then raise; end if; rejected:=true; end;
 if not rejected then raise exception 'incorrect price accepted'; end if;
 result:=public.spry_apply_checkout_event(o,session_id,1000000,em,intent,event_id);
 w:=(result->>'workspace')::uuid;
 if w is null or result->>'state'<>'applied' then raise exception 'direct payment not applied'; end if;
 replay:=public.spry_apply_checkout_event(o,session_id,1000000,em,intent,event_id);
 if replay is distinct from result then raise exception 'event replay changed result'; end if;
 replay:=public.spry_apply_checkout_event(o,session_id,1000000,em,intent,event_id||'B');
 if replay is distinct from result then raise exception 'payment replay changed result'; end if;
 if not exists(select 1 from public.spry_clients where id=w and service_tier='implementation') or (select client_id from public.spry_contacts where id=c) is distinct from w then raise exception 'workspace not activated'; end if;
 if (select count(*) from public.spry_memberships where client_id=w)<>1 or not exists(select 1 from public.spry_memberships where client_id=w and user_id=u) then raise exception 'incorrect membership'; end if;
 if exists(select 1 from public.spry_assessments where client_id=w) then raise exception 'synthetic Blueprint created'; end if;
 if (select count(*) from public.spry_lifecycle_eligible where contact_id=c and kind='implementation_welcome')<>1 then raise exception 'missing or duplicated kickoff'; end if;
 if exists(select 1 from public.spry_lifecycle_eligible where contact_id=c and kind in ('inquiry_ack','profile_results','checkout_recovery')) then raise exception 'paid direct buyer eligible for presales followup'; end if;
 -- Provider-shaped synthetic kickoff events; no actual appointment is created.
 perform public.spry_record_cal_booking(encode(sha256(convert_to(em||'kickoff1','UTF8')),'hex'),'kickoff_'||u::text,null,'kickoff',em,'confirmed',now(),now()+interval '1 day',now()+interval '1 day 1 hour');
 if public.spry_kickoff_booking(w,v,'kickoff_'||u::text) is not null then raise exception 'foreign kickoff receipt accepted'; end if;
 if jsonb_array_length(public.spry_kickoff_booking(w,u,null)->'bookings')<>0 then raise exception 'unverified kickoff receipt visible'; end if;
 if coalesce(jsonb_array_length(public.spry_kickoff_booking(w,u,'kickoff_'||u::text)->'bookings'),0)<>1 then raise exception 'paid kickoff receipt missing'; end if;
 perform public.spry_record_cal_booking(encode(sha256(convert_to(em||'kickoff2','UTF8')),'hex'),'kickoff_'||v::text,'kickoff_'||u::text,'kickoff',em,'confirmed',now()+interval '1 second',now()+interval '2 days',now()+interval '2 days 1 hour');
 if not exists(select 1 from jsonb_array_elements(public.spry_kickoff_booking(w,u,null)->'bookings') j where j->>'state'='confirmed' and (j->>'starts_at')::timestamptz=now()+interval '2 days') then raise exception 'rescheduled receipt missing'; end if;
 perform public.spry_record_cal_booking(encode(sha256(convert_to(em||'kickoff3','UTF8')),'hex'),'kickoff_'||v::text,null,'kickoff',em,'cancelled',now()+interval '2 seconds',now()+interval '2 days',now()+interval '2 days 1 hour');
 if exists(select 1 from jsonb_array_elements(public.spry_kickoff_booking(w,u,null)->'bookings') j where j->>'state'='confirmed') then raise exception 'cancelled kickoff still confirmed'; end if;
 update public.spry_clients set service_tier='suspended' where id=w;
 if public.spry_kickoff_booking(w,u,null) is not null then raise exception 'suspended kickoff access'; end if;
 if exists(select 1 from public.spry_lifecycle_eligible where contact_id=c and kind in ('implementation_welcome','inquiry_ack','profile_results')) then raise exception 'suspended customer notification eligible'; end if;
end $$;
rollback;
