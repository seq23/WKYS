-- Rollback-only PostgreSQL regression for auto-revision.sql. One client (one spry_contacts row).
-- Proves:
-- 1. The claim batches every request since the latest delivery into ONE job, labels the window inside/outside, never starts a
--    second job while one is drafting, never covers a request twice, and waits while a correction draft is unresolved.
-- 2. The draft is saved privately (revision n+1, needs_qa); the published customer version is untouched until a release.
-- 3. A draft cannot be bound without two distinct clean independent reviews (a red-list review is refused).
-- 4. Switch OFF (the default): spry_autorev_release returns false and nothing is published.
-- 5. Switch ON: release publishes with an AUTO approval, but only when flags are clear, nothing is held, the order is paid;
--    otherwise it returns false. Only a signed-in owner can change the switch, with an expected version and a reason; logged.
-- 6. The human-approval guards stay shut for everyone else (a direct AUTO approval, a direct publication change).
-- 7. A job that outlives its lease fails with a plain reason; each finished job is announced exactly once.
begin;
create or replace function pg_temp.autorev_reviews(w uuid,f uuid,verdict text) returns uuid[] language plpgsql as $$
declare r public.spry_blueprint_revisions%rowtype;arev integer;a uuid;b uuid;
 v jsonb:=jsonb_build_object('version',1,'verdict',verdict,'findings',case when verdict='pass' then '[]'::jsonb
  else jsonb_build_array(jsonb_build_object('section','Architecture','issue','Unverified claim')) end);
begin
 select x.* into r from public.spry_blueprint_current c join public.spry_blueprint_revisions x on (x.client_id,x.revision)=(c.client_id,c.revision) where c.client_id=w;
 select revision into arev from public.spry_assessments where client_id=w;
 a:=public.spry_reserve_assessment_provider('gemini','publication_review','synthetic-checker',100,100,null,null,w,arev,f);
 b:=public.spry_reserve_assessment_provider('gemini','publication_review','synthetic-checker',100,100,null,null,w,arev,f);
 if a is null or b is null or a=b then raise exception 'review reservation refused';end if;
 if not coalesce(public.spry_record_assessment_usage(a,'received',50,50),false) or not coalesce(public.spry_record_assessment_usage(b,'received',50,50),false) then raise exception 'review usage refused';end if;
 if public.spry_record_bound_publication_review(a,r.report_sha256,r.proposal_sha256,false,v,r.research_snapshot_id,r.export_json) is distinct from a
  or public.spry_record_bound_publication_review(b,r.report_sha256,r.proposal_sha256,false,v,r.research_snapshot_id,r.export_json) is distinct from b then raise exception 'bound review refused';end if;
 return array[a,b];
end $$;

do $$
declare
 founder_u uuid:=gen_random_uuid();
 c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;used bigint;
 em text:=gen_random_uuid()::text||'@example.invalid';
 rep text:=repeat('Synthetic Blueprint report line for the auto revision smoke test. ',4);
 rep_h text:=encode(sha256(convert_to(rep,'UTF8')),'hex');
 prop_h text:=encode(sha256(convert_to('','UTF8')),'hex');
 review_json text:='{"version":1,"verdict":"fail","findings":[{"section":"Executive summary","issue":"Minor phrasing preference"}],"repairs":1,"writer_calls":3,"writer_rewrites":0}';
 exp jsonb;snap uuid;rev_id uuid;
 jb jsonb;job1 uuid;job2 uuid;job3 uuid;g jsonb;n integer;rr uuid[];rep2 text;ex2 jsonb;ex1 jsonb;ann jsonb;seen uuid[]:='{}';
 r1 uuid;r2 uuid;r3 uuid;r4 uuid;r5 uuid;job4 uuid;
begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then
  raise exception 'pause and drain automation before auto-revision smoke';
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

 -- A paid customer whose Blueprint (revision 1) is published through the owner's own override, as the cockpit smoke does.
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic auto revision fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_autorev_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now()-interval '30 hours',answers=jsonb_build_object('buyer_family','owner','automation_scope','business','tools','Make') where client_id=w;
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
 perform set_config('request.jwt.claim.sub',founder_u::text,true),
  set_config('request.jwt.claims',jsonb_build_object('sub',founder_u,'role','authenticated','aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','otp'),jsonb_build_object('method','totp')))::text,true);
 perform public.spry_blueprint_override_flag(w,1,rep_h,'Petty phrasing preference; Blueprint is buyer-ready.',true);
 perform public.spry_blueprint_schedule_release(w,1,rep_h,clock_timestamp()+interval '1 minute','Schedule for the auto revision smoke');
 update public.spry_blueprint_revisions set scheduled_release_at=clock_timestamp()-interval '1 minute' where client_id=w and revision=1;
 perform set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','',true);
 if (public.spry_blueprint_release_due()->>'released')::integer<1 then raise exception 'fixture revision 1 was not published';end if;

 -- 1. No request yet: nothing to claim.
 if public.spry_autorev_claim() is not null then raise exception 'claim returned a job with no request';end if;
 -- Requests made before the delivery never count.
 insert into public.spry_portal_requests(client_id,user_id,subject,message,created_at) values(w,founder_u,'Free revision request','Too early, before delivery',now()-interval '2 days');
 if public.spry_autorev_claim() is not null then raise exception 'a request before delivery was claimed';end if;
 insert into public.spry_portal_requests(client_id,user_id,subject,message,created_at) values(w,founder_u,'Free revision request','We use Make, not Zapier',now()+interval '1 minute') returning id into r1;
 insert into public.spry_portal_requests(client_id,user_id,subject,message,created_at) values(w,founder_u,'Free revision request','Also mention our CRM is HubSpot',now()+interval '2 minutes') returning id into r2;
 insert into public.spry_portal_requests(client_id,user_id,subject,message,created_at) values(w,founder_u,'Another subject','Not a revision request',now()+interval '3 minutes');
 jb:=public.spry_autorev_claim();
 if jb is null or (jb->>'client_id')::uuid<>w then raise exception 'claim did not return the client job';end if;
 job1:=(jb->>'job_id')::uuid;
 if jb->>'window_label'<>'inside' or (jb->>'base_revision')::integer<>1 then raise exception 'first job label or base wrong: %',jb;end if;
 if jsonb_array_length(jb->'requests')<>2 then raise exception 'first job did not batch two requests';end if;
 if (select count(*) from jsonb_array_elements(jb->'requests') e where e->>'id' in (r1::text,r2::text))<>2 then raise exception 'job did not hold both requests';end if;
 if jb->'customer'->>'email' is distinct from em then raise exception 'job customer wrong';end if;
 if public.spry_autorev_claim() is not null then raise exception 'second job started while one was drafting';end if;

 -- 2. The private draft. The published version stays exactly as it was.
 g:=public.spry_autorev_get(job1);
 if (g->>'actor')::uuid<>founder_u or g->'intake'->>'tools'<>'Make' then raise exception 'get did not return actor and intake';end if;
 rep2:=rep||' Revised: Make replaces Zapier in Quick Win 2.';
 ex1:=g->'export_json';
 ex2:=jsonb_set(jsonb_set(ex1,'{report_sha256}',to_jsonb(encode(sha256(convert_to(rep2,'UTF8')),'hex'))),'{sections}','{"Architecture":"Make replaces Zapier"}'::jsonb);
 if public.spry_autorev_record(job1,'Name Make instead of Zapier in Quick Win 2.','[{"section":"Architecture"}]'::jsonb) is not true then raise exception 'record refused';end if;
 n:=public.spry_autorev_start(job1);
 if n<>2 then raise exception 'correction start should be revision 2, got %',n;end if;
 begin
  perform public.spry_autorev_bind(job1,(select id from public.spry_assessment_reviews where client_id=w limit 1),(select id from public.spry_assessment_reviews where client_id=w limit 1),'{}'::jsonb,true);
  raise exception 'bound before the draft was saved';
 exception when raise_exception then if sqlerrm like '%saved' then raise;end if;end;
 begin
  perform public.spry_autorev_save(job1,rep2,jsonb_set(ex2,'{evidence}','[{"claim":"forged"}]'::jsonb),'','Client revision requested: forged evidence');
  raise exception 'forged evidence accepted';
 exception when raise_exception then if sqlerrm like '%accepted' then raise;end if;end;
 begin
  perform public.spry_autorev_save(job1,rep2,ex2,'','short');
  raise exception 'short note accepted';
 exception when raise_exception then if sqlerrm like '%accepted' then raise;end if;end;
 n:=public.spry_autorev_save(job1,rep2,ex2,'','Client revision requested: name Make in Quick Win 2');
 if n<>3 then raise exception 'draft revision should be 3, got %',n;end if;
 if (select report from public.spry_assessment_publications where client_id=w)<>rep then raise exception 'the published version changed when the draft was saved';end if;
 if (select state from public.spry_blueprint_revisions where client_id=w and revision=3)<>'needs_qa' then raise exception 'draft is not needs_qa';end if;
 if not exists(select 1 from public.spry_blueprint_publication_history where client_id=w and revision=1 and report_sha256=rep_h) then raise exception 'revision 1 was not archived';end if;
 g:=public.spry_autorev_draft(job1);
 if (g->>'revision')::integer<>3 or g->>'report'<>rep2 or g->'intake'->>'tools'<>'Make' or (g->>'assessment_revision')::integer is null then raise exception 'draft getter wrong';end if;
 if not exists(select 1 from public.spry_blueprint_editorial_events where client_id=w and revision=2 and action='correction_start' and reason like 'AI-drafted%') then raise exception 'AI-drafted event missing';end if;
 begin
  perform public.spry_autorev_save(job1,rep2,ex2,'','Client revision requested: second save');
  raise exception 'a second draft for one job accepted';
 exception when raise_exception then if sqlerrm like '%accepted' then raise;end if;end;

 -- 3. Binding needs two distinct clean reviews. A red-list (fail) review is refused.
 rr:=pg_temp.autorev_reviews(w,founder_u,'fail');
 begin
  perform public.spry_autorev_bind(job1,rr[1],rr[2],'{}'::jsonb,true);
  raise exception 'failed reviews bound';
 exception when raise_exception then if sqlerrm like '%bound' then raise;end if;end;
 rr:=pg_temp.autorev_reviews(w,founder_u,'pass');
 begin
  perform public.spry_autorev_bind(job1,rr[1],rr[1],'{}'::jsonb,true);
  raise exception 'one review twice accepted';
 exception when raise_exception then if sqlerrm like '%accepted' then raise;end if;end;
 if not public.spry_autorev_bind(job1,rr[1],rr[2],'{"verdict":"pass"}'::jsonb,true) then raise exception 'clean reviews refused';end if;
 if (select state from public.spry_autorev_jobs where id=job1)<>'ready' or (select state from public.spry_blueprint_revisions where client_id=w and revision=3)<>'ready_for_founder_review' then raise exception 'bind did not make the draft ready';end if;

 -- 4. Switch OFF (default): never released.
 if (select auto_send from public.spry_autorev_policy where id) then raise exception 'switch is not off by default';end if;
 if public.spry_autorev_release(job1) then raise exception 'released with the switch off';end if;
 if (select report from public.spry_assessment_publications where client_id=w)<>rep or exists(select 1 from public.spry_blueprint_approvals where client_id=w and revision=3) then raise exception 'switch off still approved or published';end if;

 -- 6. The guards stay shut for everyone else.
 begin
  insert into public.spry_blueprint_approvals(client_id,revision,actor,mechanism,report_sha256,export_sha256,proposal_sha256,research_snapshot_id,review_id,proposal_review_id,policy_version)
  select r.client_id,r.revision,null,'AUTO',r.report_sha256,r.export_sha256,r.proposal_sha256,r.research_snapshot_id,r.review_id,r.proposal_review_id,(select max(version) from public.spry_blueprint_policy_versions)
  from public.spry_blueprint_revisions r where r.client_id=w and r.revision=3;
  raise exception 'direct AUTO approval accepted';
 exception when raise_exception then if sqlerrm like '%accepted' then raise;end if;end;
 begin
  update public.spry_assessment_publications set report=report||' x',report_sha256=encode(sha256(convert_to(report||' x','UTF8')),'hex') where client_id=w;
  raise exception 'direct publication change accepted';
 exception when raise_exception then if sqlerrm like '%accepted' then raise;end if;end;
 if public.spry_autorev_release_open(w) or public.spry_autorev_release_open(w,2) then raise exception 'release_open true outside a release';end if;

 -- 5a. Only the signed-in owner changes the switch, with the current version and a reason. Logged.
 begin
  perform public.spry_autorev_set_policy(true,1,'Turning the switch on for the smoke test');
  raise exception 'switch changed without a signed-in owner';
 exception when raise_exception then if sqlerrm like '%without%' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',founder_u::text,true),
  set_config('request.jwt.claims',jsonb_build_object('sub',founder_u,'role','authenticated','aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','otp'),jsonb_build_object('method','totp')))::text,true);
 begin
  perform public.spry_autorev_set_policy(true,1,'short');
  raise exception 'switch changed with a short reason';
 exception when raise_exception then if sqlerrm like '%short reason' then raise;end if;end;
 begin
  perform public.spry_autorev_set_policy(true,7,'A stale version must be refused');
  raise exception 'switch changed with a stale version';
 exception when raise_exception then if sqlerrm like '%stale version' then raise;end if;end;
 g:=public.spry_autorev_set_policy(true,1,'Turning the switch on for the smoke test');
 if (g->>'auto_send')::boolean is not true or (g->>'version')::bigint<>2 then raise exception 'switch not on at version 2';end if;
 if not exists(select 1 from public.spry_autorev_policy_log where version=2 and auto_send and actor=founder_u and reason like 'Turning%') then raise exception 'switch change not logged';end if;
 g:=public.spry_autorev_overview(w);
 if (g->>'auto_send')::boolean is not true or g->'job'->>'state'<>'ready' or g->'job'->>'draft_state'<>'ready_for_founder_review' then raise exception 'overview wrong: %',g;end if;
 perform set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','',true);

 -- 5b. Switch ON, but each unsafe condition still returns false and publishes nothing.
 update public.spry_autorev_jobs set flags_clear=false where id=job1;
 if public.spry_autorev_release(job1) then raise exception 'released with a flagged item';end if;
 update public.spry_autorev_jobs set flags_clear=true where id=job1;
 insert into public.spry_blueprint_holds(client_id,reason,actor) values(w,'SMOKE_HOLD',founder_u);
 if public.spry_autorev_release(job1) then raise exception 'released while held';end if;
 delete from public.spry_blueprint_holds where client_id=w;
 update public.spry_orders set status='refunded' where id=o;
 if public.spry_autorev_release(job1) then raise exception 'released on a refunded order';end if;
 update public.spry_orders set status='paid' where id=o;
 if (select report from public.spry_assessment_publications where client_id=w)<>rep then raise exception 'a refused release still published';end if;
 if (select state from public.spry_autorev_jobs where id=job1)<>'ready' then raise exception 'a refused release changed the job';end if;

 -- 5c. Switch ON + clean + nothing held: published with an AUTO approval, never a person's signature.
 if not public.spry_autorev_release(job1) then raise exception 'clean draft not released with the switch on';end if;
 if (select report from public.spry_assessment_publications where client_id=w)<>rep2 then raise exception 'the customer version is not the new draft';end if;
 if (select state from public.spry_autorev_jobs where id=job1)<>'sent' or (select state from public.spry_blueprint_revisions where client_id=w and revision=3)<>'published' then raise exception 'job or revision not sent';end if;
 if not exists(select 1 from public.spry_blueprint_approvals where client_id=w and revision=3 and mechanism='AUTO' and actor is null) then raise exception 'AUTO approval row missing';end if;
 if not exists(select 1 from public.spry_blueprint_editorial_events where client_id=w and revision=3 and action='release' and reason like 'Published automatically%') then raise exception 'automatic release not logged';end if;
 if public.spry_autorev_release(job1) then raise exception 'a sent job released twice';end if;
 if public.spry_autorev_release_open(w) then raise exception 'release_open stayed true after the release';end if;

 -- 1b. The next batch holds only the later request, and is labelled outside the free window (the one free revision is used).
 insert into public.spry_portal_requests(client_id,user_id,subject,message,created_at) values(w,founder_u,'Free revision request','One more change please',now()+interval '4 minutes') returning id into r3;
 jb:=public.spry_autorev_claim();
 if jb is null then raise exception 'later request not claimed';end if;
 job2:=(jb->>'job_id')::uuid;
 if jsonb_array_length(jb->'requests')<>1 or jb->'requests'->0->>'id'<>r3::text then raise exception 'second job did not hold only the later request';end if;
 if jb->>'window_label'<>'outside' or (jb->>'base_revision')::integer<>3 then raise exception 'second job label or base wrong: %',jb;end if;
 -- A job that outlives its lease fails with a plain reason, and still covers its requests (no silent retry).
 update public.spry_autorev_jobs set lease_until=now()-interval '1 minute' where id=job2;
 if public.spry_autorev_claim() is not null then raise exception 'an expired job was claimed again';end if;
 if (select state from public.spry_autorev_jobs where id=job2)<>'failed' or coalesce((select failure from public.spry_autorev_jobs where id=job2),'')='' then raise exception 'expired job not failed with a reason';end if;

 -- 3a. A job that fails after its private copy is made (the writer stopped: TEST walk 21 Dec 2026) leaves that copy on top.
 -- Without a new request nothing is claimed; a new request restarts from the published revision 3, never from the dead copy.
 insert into public.spry_portal_requests(client_id,user_id,subject,message,created_at) values(w,founder_u,'Free revision request','Swap every tool name',now()+interval '4 minutes 30 seconds') returning id into r5;
 jb:=public.spry_autorev_claim();
 job4:=(jb->>'job_id')::uuid;
 if job4 is null or (jb->>'base_revision')::integer<>3 then raise exception 'dead-draft job not claimed from 3: %',jb;end if;
 n:=public.spry_autorev_start(job4);
 if n<>4 then raise exception 'dead-draft copy should be revision 4, got %',n;end if;
 if not public.spry_autorev_finish(job4,'failed',null,'Claude reply incomplete or truncated.') then raise exception 'finish failed refused';end if;
 if (select revision from public.spry_blueprint_current where client_id=w)<>4 then raise exception 'dead copy is not on top';end if;
 if public.spry_autorev_claim() is not null then raise exception 'a failed job was retried without a new request';end if;

 -- 3b. A red-list review: the draft stays private and waiting, switch on or off.
 insert into public.spry_portal_requests(client_id,user_id,subject,message,created_at) values(w,founder_u,'Free revision request','Claim a result we cannot prove',now()+interval '5 minutes') returning id into r4;
 jb:=public.spry_autorev_claim();
 job3:=(jb->>'job_id')::uuid;
 if jsonb_array_length(jb->'requests')<>1 or jb->'requests'->0->>'id'<>r4::text then raise exception 'third job did not hold only the newest request';end if;
 if (jb->>'base_revision')::integer<>3 then raise exception 'third job did not restart from the published revision 3: %',jb;end if;
 g:=public.spry_autorev_get(job3);
 if (g->>'revision')::integer<>3 then raise exception 'get did not read the published revision under the dead copy';end if;
 ex1:=g->'export_json';
 rep2:=rep2||' Third draft.';
 ex2:=jsonb_set(jsonb_set(ex1,'{report_sha256}',to_jsonb(encode(sha256(convert_to(rep2,'UTF8')),'hex'))),'{sections}','{"Architecture":"Third"}'::jsonb);
 n:=public.spry_autorev_start(job3);
 if n<>5 then raise exception 'third correction start should be revision 5 (over the dead copy 4)';end if;
 if (select report from public.spry_blueprint_revisions where client_id=w and revision=5)<>(select report from public.spry_blueprint_revisions where client_id=w and revision=3) then raise exception 'fresh copy is not the published revision';end if;
 if (select state from public.spry_blueprint_revisions where client_id=w and revision=4)<>'needs_qa' then raise exception 'the dead copy was changed';end if;
 n:=public.spry_autorev_save(job3,rep2,ex2,'','Client revision requested: third change');
 if n<>6 then raise exception 'third draft should be revision 6';end if;
 rr:=pg_temp.autorev_reviews(w,founder_u,'fail');
 begin
  perform public.spry_autorev_bind(job3,rr[1],rr[2],'{}'::jsonb,true);
  raise exception 'red-list draft bound';
 exception when raise_exception then if sqlerrm like '%bound' then raise;end if;end;
 if not public.spry_autorev_finish(job3,'held','{"verdict":"fail"}'::jsonb,'QA found a claim that needs the founder') then raise exception 'finish held refused';end if;
 if public.spry_autorev_release(job3) then raise exception 'a held draft was released';end if;
 if (select state from public.spry_blueprint_revisions where client_id=w and revision=6)<>'needs_qa' then raise exception 'held draft left needs_qa';end if;
 if (select report from public.spry_assessment_publications where client_id=w)<>(select report from public.spry_blueprint_revisions where client_id=w and revision=3) then raise exception 'a held draft changed the customer version';end if;
 if public.spry_autorev_finish(job3,'failed',null,'again') then raise exception 'a finished job was finished again';end if;
 -- While a draft waits for the founder, a newer request is not drafted over it.
 insert into public.spry_portal_requests(client_id,user_id,subject,message,created_at) values(w,founder_u,'Free revision request','Yet another change',now()+interval '6 minutes');
 if public.spry_autorev_claim() is not null then raise exception 'drafted over an unresolved draft';end if;

 -- 7. Each finished job is announced exactly once: sent, failed, held (never the same twice).
 for n in 1..4 loop
  ann:=public.spry_autorev_next_announce();
  if ann is null then raise exception 'announcement % missing',n;end if;
  if (ann->>'job_id')::uuid=any(seen) then raise exception 'job announced twice';end if;
  seen:=seen||(ann->>'job_id')::uuid;
  if ann->'customer'->>'email' is distinct from em or jsonb_array_length(ann->'requests')<1 then raise exception 'announcement missing customer or requests';end if;
  if not public.spry_autorev_mark_announced((ann->>'job_id')::uuid) then raise exception 'mark announced refused';end if;
  if public.spry_autorev_mark_announced((ann->>'job_id')::uuid) then raise exception 'announced twice';end if;
 end loop;
 if public.spry_autorev_next_announce() is not null then raise exception 'announcement left over';end if;
 if not (job1=any(seen) and job2=any(seen) and job3=any(seen) and job4=any(seen)) then raise exception 'not every job announced';end if;
end $$;
rollback;
