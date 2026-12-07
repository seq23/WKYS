-- Rollback-only PostgreSQL regression for blueprint-save-flagged-drafts.sql.
-- Proves that REVIEW_UNRESOLVED saves the completed draft and Gemini review findings privately for founder review
-- (spry_assessments.draft + ai_review AND spry_blueprint_revisions state='needs_qa', review_id=null), NEVER publishes
-- to the customer, is refused by auto-publish, and allows a subsequent passing job to advance to revision 2.
begin;
do $$
declare
 c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;used bigint;
 em text:=gen_random_uuid()::text||'@example.invalid';
 rep text:=repeat('Synthetic Blueprint report line for flagged draft smoke test. ',4);
 rep_h text:=encode(sha256(convert_to(rep,'UTF8')),'hex');
 prop_h text:=encode(sha256(convert_to('','UTF8')),'hex');
 exp jsonb;
 snap uuid;rev_id uuid;
 review_json text:='{"version":1,"verdict":"fail","findings":[{"section":"Executive summary","issue":"Unresolved reviewer finding"}],"repairs":1,"writer_calls":3,"writer_rewrites":0}';
 pass_json text:='{"version":1,"verdict":"pass","findings":[],"repairs":0,"writer_calls":3,"writer_rewrites":0}';
 rep2 text:=repeat('Synthetic passing Blueprint report line after flagged draft smoke. ',4);
 rep2_h text:=encode(sha256(convert_to(rep2,'UTF8')),'hex');
 exp2 jsonb;snap2 uuid;rev2_id uuid;
begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before flagged-draft smoke';end if;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 update public.spry_ai_budget set daily_microusd=used+100000000,assessment_microusd=100000000 where id;
 insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate) values
  ('blueprint_generation','anthropic','synthetic-writer',true,5,20),('independent_review','gemini','synthetic-checker',true,4,18)
  on conflict(role) do update set provider=excluded.provider,model=excluded.model,enabled=true,input_rate=excluded.input_rate,output_rate=excluded.output_rate;
 update public.spry_ai_operations set paused=false where id;
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic flagged-draft fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now() where client_id=w;
 perform public.spry_scan_jobs();
 select id into k from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 update public.spry_automation_settings set paused=false where id;
 select * into j from public.spry_claim_job();if j.id is distinct from k then raise exception 'claim failed';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'start failed';end if;
 select * into j from public.spry_automation_jobs where id=k;
 snap:=public.spry_save_assessment_research(k,j.lease_id,'[]'::jsonb);
 rev_id:=public.spry_reserve_assessment_provider('gemini','repair_review','synthetic-checker',1000,16000,k,j.lease_id,null,null,null);
 if rev_id is null then raise exception 'review reservation refused';end if;
 if not public.spry_record_assessment_usage(rev_id,'received',1000,100) then raise exception 'review usage refused';end if;
 exp:=jsonb_build_object('version',1,'report_sha256',rep_h,'sections',jsonb_build_object(),'financial_model',jsonb_build_object(),'financial_inputs',jsonb_build_object(),'evidence','[]'::jsonb);
 if public.spry_record_bound_publication_review(rev_id,rep_h,prop_h,false,review_json::jsonb,snap,exp)<>rev_id then raise exception 'bound review failed';end if;
 if public.spry_finish_assessment_job(k,j.lease_id,'failed','REVIEW_UNRESOLVED',rep,review_json,'[{"section":"Executive summary","issue":"Unresolved reviewer finding"}]'::jsonb)<>'failed' then raise exception 'flagged finish not failed';end if;
 -- Saved privately on spry_assessments, NEVER published to customer:
 if not exists(select 1 from public.spry_assessments where client_id=w and draft=rep and ai_review=review_json and draft_status='failed' and status='submitted' and report='') then raise exception 'flagged draft not saved cleanly on spry_assessments';end if;
 if exists(select 1 from public.spry_assessment_publications where client_id=w) then raise exception 'flagged draft must never publish';end if;
 -- Saved privately in spry_blueprint_revisions as needs_qa with review_id=null:
 if not exists(select 1 from public.spry_blueprint_current cur join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision) where cur.client_id=w and cur.revision=1 and r.state='needs_qa' and r.review_id is null and r.report=rep and r.report_sha256=rep_h and r.export_json=exp) then raise exception 'flagged draft not saved in spry_blueprint_revisions';end if;
 -- Auto-publish must refuse the needs_qa revision:
 if public.spry_blueprint_auto_publish(w,1) then raise exception 'auto_publish must refuse flagged needs_qa revision';end if;
 -- A subsequent passing job advances cleanly to revision 2 without PUBLICATION_CONFLICT:
 update public.spry_automation_jobs set state='queued',available_at='-infinity',attempts=1,draft_revision=(select revision from public.spry_assessments where client_id=w) where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k then raise exception 're-claim failed';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 're-start failed';end if;
 select * into j from public.spry_automation_jobs where id=k;
 snap2:=public.spry_save_assessment_research(k,j.lease_id,'[]'::jsonb);
 rev2_id:=public.spry_reserve_assessment_provider('gemini','draft_review','synthetic-checker',1000,16000,k,j.lease_id,null,null,null);
 if rev2_id is null then raise exception 'pass review reservation refused';end if;
 if not public.spry_record_assessment_usage(rev2_id,'received',1000,100) then raise exception 'pass review usage refused';end if;
 exp2:=jsonb_build_object('version',1,'report_sha256',rep2_h,'sections',jsonb_build_object(),'financial_model',jsonb_build_object(),'financial_inputs',jsonb_build_object(),'evidence','[]'::jsonb);
 if public.spry_record_bound_publication_review(rev2_id,rep2_h,prop_h,false,pass_json::jsonb,snap2,exp2)<>rev2_id then raise exception 'bound pass review failed';end if;
 if public.spry_finish_and_publish_assessment(k,j.lease_id,rep2,pass_json,rev2_id,snap2,exp2)<>'done' then raise exception 'passing job after flagged draft refused';end if;
 if not exists(select 1 from public.spry_blueprint_current cur join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision) where cur.client_id=w and cur.revision=2 and r.state='ready_for_founder_review' and r.review_id=rev2_id) then raise exception 'revision 2 not ready_for_founder_review';end if;
end $$;
rollback;
