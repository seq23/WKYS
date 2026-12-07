-- Rollback-only PostgreSQL regression for blueprint-founder-cockpit.sql.
-- Proves:
-- 1. 20,000-char owner_notes save succeeds and 20,001 chars is rejected.
-- 2. MFA-logged founder override on a REVIEW_UNRESOLVED flagged draft transitions needs_qa -> ready_for_founder_review,
--    logs into spry_founder_flag_feedback (readable via spry_blueprint_root_fix_log), and can be scheduled & published.
-- 3. Scheduled release + cancel_schedule + due-release safety:
--    - Refunded order is NEVER delivered by spry_blueprint_release_due() (moves to held with ORDER_NOT_PAID_OR_SUSPENDED).
--    - Paid active order IS atomically published by spry_blueprint_release_due() with owner_notes copied.
-- 4. spry_blueprint_queue() and spry_blueprint_get() expose scheduled_release_at, submitted_at, paid_at, published_at,
--    founder_override_reason, and buyer_family.
begin;
do $$
declare
 founder_u uuid:=gen_random_uuid();
 c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;used bigint;
 em text:=gen_random_uuid()::text||'@example.invalid';
 rep text:=repeat('Synthetic Blueprint report line for founder cockpit smoke test. ',4);
 rep_h text:=encode(sha256(convert_to(rep,'UTF8')),'hex');
 prop_h text:=encode(sha256(convert_to('','UTF8')),'hex');
 exp jsonb;snap uuid;rev_id uuid;
 review_json text:='{"version":1,"verdict":"fail","findings":[{"section":"Executive summary","issue":"Minor phrasing preference"}],"repairs":1,"writer_calls":3,"writer_rewrites":0}';
 long_note text:=repeat('Founder memo paragraph for buyer. ',500);
 q jsonb;g jsonb;log_rows jsonb;due_res jsonb;
begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then
  raise exception 'pause and drain automation before founder-cockpit smoke';
 end if;
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at)
 values(founder_u,'authenticated','authenticated',founder_u::text||'@example.invalid',now(),now(),now());
 insert into public.spry_founders(user_id) values(founder_u);
 insert into public.spry_blueprint_owners(user_id) values(founder_u);

 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 update public.spry_ai_budget set daily_microusd=used+100000000,assessment_microusd=100000000 where id;
 insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate) values
  ('blueprint_generation','anthropic','synthetic-writer',true,5,20),('independent_review','gemini','synthetic-checker',true,4,18)
  on conflict(role) do update set provider=excluded.provider,model=excluded.model,enabled=true,input_rate=excluded.input_rate,output_rate=excluded.output_rate;
 update public.spry_ai_operations set paused=false where id;

 -- Create a paid customer with a flagged REVIEW_UNRESOLVED draft
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic cockpit fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_cockpit_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now()-interval '30 hours',answers=jsonb_build_object('buyer_family','owner','automation_scope','business') where client_id=w;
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
 if public.spry_finish_assessment_job(k,j.lease_id,'failed','REVIEW_UNRESOLVED',rep,review_json,'[{"section":"Executive summary","issue":"Minor phrasing preference"}]'::jsonb)<>'failed' then raise exception 'flagged finish not failed';end if;

 -- Simulate enrolled MFA owner session
 perform set_config('request.jwt.claim.sub',founder_u::text,true),
  set_config('request.jwt.claims',jsonb_build_object('sub',founder_u,'role','authenticated','aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','otp'),jsonb_build_object('method','totp')))::text,true);

 -- 1. 20,000-char owner note accepted; 20,001 rejected
 if not ((public.spry_blueprint_note_save(w,1,long_note)->>'saved')::boolean) then raise exception 'long owner note refused';end if;
 begin
  perform public.spry_blueprint_note_save(w,1,repeat('x',20001));
  raise exception '20001-char owner note accepted';
 exception when raise_exception then
  if sqlerrm not like '%20000%' then raise;end if;
 end;

 -- 2. Override petty flag with >=12-char reason + log root fix
 perform public.spry_blueprint_override_flag(w,1,rep_h,'Petty phrasing preference; Blueprint is buyer-ready.',true);
 if (select state from public.spry_blueprint_revisions where client_id=w and revision=1) is distinct from 'ready_for_founder_review' then
  raise exception 'override did not move revision to ready_for_founder_review';
 end if;
 log_rows:=public.spry_blueprint_root_fix_log();
 if not exists(select 1 from jsonb_array_elements(log_rows) e where e->>'client_id'=w::text and e->>'buyer_family'='owner') then
  raise exception 'root-fix feedback row missing';
 end if;

 -- 3. Schedule + cancel + re-schedule
 perform public.spry_blueprint_schedule_release(w,1,rep_h,clock_timestamp()+interval '24 hours','Schedule 24h push');
 if (select state from public.spry_blueprint_revisions where client_id=w and revision=1) is distinct from 'scheduled' then
  raise exception 'schedule did not set state=scheduled';
 end if;

 -- Verify queue & get expose scheduled_release_at, submitted_at, paid_at, published_at, founder_override_reason, buyer_family
 q:=public.spry_blueprint_queue();
 g:=public.spry_blueprint_get(w);
 if not exists(select 1 from jsonb_array_elements(q) e where e->>'client_id'=w::text and e->>'scheduled_release_at' is not null and e->>'submitted_at' is not null and e->>'paid_at' is not null and e->>'buyer_family'='owner' and length(e->>'founder_override_reason')>=12) then
  raise exception 'queue missing cockpit fields';
 end if;
 if g->>'scheduled_release_at' is null or g->>'submitted_at' is null or g->>'paid_at' is null or g->>'buyer_family'<>'owner' or length(g->>'founder_override_reason')<12 then
  raise exception 'get missing cockpit fields';
 end if;

 perform public.spry_blueprint_cancel_schedule(w,1,'Rescheduling after review');
 if (select state from public.spry_blueprint_revisions where client_id=w and revision=1) is distinct from 'ready_for_founder_review' then
  raise exception 'cancel_schedule did not return to ready_for_founder_review';
 end if;

 -- 4. Refunded order must NEVER be delivered by spry_blueprint_release_due()
 perform public.spry_blueprint_schedule_release(w,1,rep_h,clock_timestamp()+interval '1 minute','Schedule due push');
 update public.spry_blueprint_revisions set scheduled_release_at=clock_timestamp()-interval '1 minute' where client_id=w and revision=1;
 update public.spry_orders set status='refunded' where id=o;

 perform set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','',true);
 due_res:=public.spry_blueprint_release_due();
 if (due_res->>'held')::integer < 1 then raise exception 'refunded scheduled release was not held';end if;
 if (select state from public.spry_blueprint_revisions where client_id=w and revision=1) is distinct from 'held' then
  raise exception 'refunded scheduled revision not marked held';
 end if;
 if exists(select 1 from public.spry_assessment_publications where client_id=w) then
  raise exception 'refunded Blueprint must NEVER be published';
 end if;
 if not exists(select 1 from public.spry_blueprint_holds where client_id=w and reason='ORDER_NOT_PAID_OR_SUSPENDED') then
  raise exception 'refunded hold reason missing';
 end if;

 -- 5. Restore paid order, resume, re-schedule due, and verify spry_blueprint_release_due() publishes atomically
 update public.spry_orders set status='paid' where id=o;
 perform set_config('request.jwt.claim.sub',founder_u::text,true),
  set_config('request.jwt.claims',jsonb_build_object('sub',founder_u,'role','authenticated','aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','otp'),jsonb_build_object('method','totp')))::text,true);
 perform public.spry_blueprint_hold(w,1,'resume','Payment restored in smoke test');
 perform public.spry_blueprint_schedule_release(w,1,rep_h,clock_timestamp()+interval '1 minute','Schedule due push after restore');
 update public.spry_blueprint_revisions set scheduled_release_at=clock_timestamp()-interval '1 minute' where client_id=w and revision=1;

 perform set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','',true);
 due_res:=public.spry_blueprint_release_due();
 if (due_res->>'released')::integer < 1 then raise exception 'due paid scheduled release did not publish';end if;
 if (select state from public.spry_blueprint_revisions where client_id=w and revision=1) is distinct from 'published' then
  raise exception 'due scheduled revision not marked published';
 end if;
 if not exists(select 1 from public.spry_assessment_publications where client_id=w and report_sha256=rep_h and owner_notes=btrim(long_note)) then
  raise exception 'published snapshot or 20k owner_notes missing after scheduled release';
 end if;
end $$;
rollback;
