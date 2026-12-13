-- Rollback-only PostgreSQL regression for blueprint-digest-v7.sql (P5, PD20, PD49, PD85, PD147). Runs only on the
-- disposable CI database after the migration (never in production). Proves:
-- 1. No digest for the exact revision: approval refused (DIGEST_MISSING).
-- 2. A flagged digest: one-click approve refused (DIGEST_FLAGGED); a clearance missing a flag id is refused; a clearance
--    made in the same transaction does not count; a clearance from an earlier request lets the approval through.
-- 3. A zero-flag digest approves in one step.
-- 4. Delivery (release) deletes the digest content and the clearance note; counts and hashes stay; no rewrite after.
-- 5. Privileges: the owner cannot write a digest; anon and authenticated read no table; the Stuck queue lists "Step N".
begin;
do $$
declare
 founder_u uuid:=gen_random_uuid();
 c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;used bigint;
 em text:=gen_random_uuid()::text||'@example.invalid';
 rep text:=repeat('Synthetic Blueprint report line for digest smoke test. ',4);
 rep_h text:=encode(sha256(convert_to(rep,'UTF8')),'hex');
 prop_h text:=encode(sha256(convert_to('','UTF8')),'hex');
 exp jsonb;snap uuid;rev_id uuid;put jsonb;g jsonb;q jsonb;
 review_json text:='{"version":1,"verdict":"fail","findings":[{"section":"Executive summary","issue":"Minor phrasing preference"}],"repairs":1,"writer_calls":3,"writer_rewrites":0}';
 flagged jsonb:='{"version":1,"blocking":[{"id":"figure_unsourced:0a1b2c3d","kind":"figure_unsourced","where":"Prioritized opportunities","text":"TEST $9,999 has no source"},{"id":"fit_check_missing:11223344","kind":"fit_check_missing","where":"Writer records","text":"TEST records missing"}],"counts":{"flags":2,"figures":3,"unsourced":1}}';
 claims jsonb:=jsonb_build_object('sub',founder_u,'role','authenticated','aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','otp'),jsonb_build_object('method','totp')));
begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then
  raise exception 'pause and drain automation before digest smoke';
 end if;
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values(founder_u,'authenticated','authenticated',founder_u::text||'@example.invalid',now(),now(),now());
 insert into public.spry_founders(user_id) values(founder_u);
 insert into public.spry_blueprint_owners(user_id) values(founder_u);
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 update public.spry_ai_budget set daily_microusd=used+100000000,assessment_microusd=100000000 where id;
 insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate) values
  ('blueprint_generation','anthropic','synthetic-writer',true,5,20),('independent_review','gemini','synthetic-checker',true,4,18)
  on conflict(role) do update set provider=excluded.provider,model=excluded.model,enabled=true,input_rate=excluded.input_rate,output_rate=excluded.output_rate;
 update public.spry_ai_operations set paused=false where id;
 c:=public.spry_capture(gen_random_uuid(),em,'TEST digest fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_digest_'||o,150000,em,'pi_'||replace(o::text,'-',''));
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
 if rev_id is null or not public.spry_record_assessment_usage(rev_id,'received',1000,100) then raise exception 'review reservation refused';end if;
 exp:=jsonb_build_object('version',1,'report_sha256',rep_h,'sections',jsonb_build_object(),'financial_model',jsonb_build_object(),'financial_inputs',jsonb_build_object(),'evidence','[]'::jsonb);
 if public.spry_record_bound_publication_review(rev_id,rep_h,prop_h,false,review_json::jsonb,snap,exp)<>rev_id then raise exception 'bound review failed';end if;
 if public.spry_finish_assessment_job(k,j.lease_id,'failed','REVIEW_UNRESOLVED',rep,review_json,'[{"section":"Executive summary","issue":"Minor phrasing preference"}]'::jsonb)<>'failed' then raise exception 'flagged finish not failed';end if;
 perform set_config('request.jwt.claim.sub',founder_u::text,true),set_config('request.jwt.claims',claims::text,true);
 perform public.spry_blueprint_override_flag(w,1,rep_h,'TEST petty phrasing preference; ready for the digest smoke.',true);
 if (select state from public.spry_blueprint_revisions where client_id=w and revision=1) is distinct from 'ready_for_founder_review' then raise exception 'fixture not ready for review';end if;

 -- 1. No digest: refused.
 begin perform public.spry_blueprint_approve(w,1);raise exception 'approved with no digest';
 exception when raise_exception then if sqlerrm not like 'DIGEST_MISSING%' then raise;end if;end;

 -- 3. A zero-flag digest approves in one step (inside a savepoint that is then undone).
 begin
  put:=public.spry_blueprint_digest_put(w,1,rep_h,'{"version":1,"blocking":[],"counts":{"flags":0}}'::jsonb);
  if (put->>'flag_count')::int<>0 then raise exception 'clean digest counted flags';end if;
  perform public.spry_blueprint_approve(w,1);
  if (select state from public.spry_blueprint_revisions where client_id=w and revision=1) is distinct from 'approved' then raise exception 'clean one-click approve failed';end if;
  raise exception 'CLEAN_OK_UNDO';
 exception when raise_exception then if sqlerrm<>'CLEAN_OK_UNDO' then raise;end if;end;
 if exists(select 1 from public.spry_blueprint_approvals where client_id=w) then raise exception 'savepoint did not undo the clean approval';end if;

 -- 2. Flagged digest (written as the service role would). One-click refused.
 put:=public.spry_blueprint_digest_put(w,1,rep_h,flagged);
 if (put->>'flag_count')::int<>2 or (put->>'cleared')::boolean then raise exception 'flag count not derived from the blocking ids: %',put;end if;
 begin perform public.spry_blueprint_approve(w,1);raise exception 'flagged order approved in one click';
 exception when raise_exception then if sqlerrm not like 'DIGEST_FLAGGED%' then raise;end if;end;
 begin perform public.spry_blueprint_approve_batch(jsonb_build_array(jsonb_build_object('client_id',w,'revision',1,'report_sha256',rep_h,'reviewed',true)),false);raise exception 'flagged order approved by batch';
 exception when raise_exception then if sqlerrm not like 'DIGEST_FLAGGED%' then raise;end if;end;
 begin perform public.spry_blueprint_digest_clear(w,1,put->>'digest_sha256',array['figure_unsourced:0a1b2c3d'],'TEST checked the figure');raise exception 'clearance with an unticked flag accepted';
 exception when raise_exception then if sqlerrm not like 'DIGEST_FLAGS_UNTICKED%' then raise;end if;end;
 begin perform public.spry_blueprint_digest_clear(w,1,repeat('0',64),array['figure_unsourced:0a1b2c3d','fit_check_missing:11223344'],'TEST checked both');raise exception 'clearance of a stale digest accepted';
 exception when raise_exception then if sqlerrm not like 'DIGEST_STALE%' then raise;end if;end;
 perform public.spry_blueprint_digest_clear(w,1,put->>'digest_sha256',array['fit_check_missing:11223344','figure_unsourced:0a1b2c3d'],'TEST checked both flags in the Blueprint');
 begin perform public.spry_blueprint_approve(w,1);raise exception 'clearance in the same request counted as two steps';
 exception when raise_exception then if sqlerrm not like 'DIGEST_FLAGGED%' then raise;end if;end;
 update public.spry_blueprint_digest_clearances set cleared_at=now()-interval '2 minutes' where client_id=w; -- an earlier request
 -- A rebuilt digest with a new flag needs a new clearance.
 perform public.spry_blueprint_digest_put(w,1,rep_h,jsonb_set(flagged,'{blocking}',(flagged->'blocking')||'[{"id":"held:99aa88bb","kind":"held","where":"x","text":"TEST held"}]'::jsonb));
 begin perform public.spry_blueprint_approve(w,1);raise exception 'old clearance covered a new flag';
 exception when raise_exception then if sqlerrm not like 'DIGEST_FLAGGED%' then raise;end if;end;
 put:=public.spry_blueprint_digest_put(w,1,rep_h,flagged);
 if not (put->>'cleared')::boolean then raise exception 'the same digest lost its clearance';end if;
 perform public.spry_blueprint_approve(w,1);
 if (select state from public.spry_blueprint_revisions where client_id=w and revision=1) is distinct from 'approved' then raise exception 'two-step approval did not approve';end if;

 -- 4. Delivery deletes the content.
 perform public.spry_blueprint_release(w,1);
 if exists(select 1 from public.spry_blueprint_digests where client_id=w and (content is not null or content_deleted_at is null)) then raise exception 'digest content kept after delivery';end if;
 if exists(select 1 from public.spry_blueprint_digest_clearances where client_id=w and note is not null) then raise exception 'clearance note kept after delivery';end if;
 if (select counts->>'flags' from public.spry_blueprint_digests where client_id=w)<>'2' then raise exception 'counts lost at delivery';end if;
 g:=public.spry_blueprint_digest_get(w);
 if g->'content'<>'null'::jsonb or (g->>'flag_count')::int<>2 then raise exception 'owner read after delivery shows content: %',g;end if;
 begin perform public.spry_blueprint_digest_put(w,1,rep_h,flagged);raise exception 'digest rewritten after delivery';
 exception when raise_exception then if sqlerrm not like 'DIGEST_%' then raise;end if;end;

 -- 5. Privileges and the Stuck queue.
 if has_function_privilege('authenticated','public.spry_blueprint_digest_put(uuid,integer,text,jsonb)','execute') then raise exception 'owner role may write a digest';end if;
 if has_table_privilege('authenticated','public.spry_blueprint_digests','select') or has_table_privilege('anon','public.spry_blueprint_digest_clearances','select') then raise exception 'digest tables readable';end if;
 insert into public.spry_portal_requests(client_id,user_id,subject,message) values(w,founder_u,'Step 4: TEST connector failed','TEST the connector says unauthorised'),(w,founder_u,'TEST general question','TEST not a stuck step');
 q:=public.spry_blueprint_stuck_queue();
 if not exists(select 1 from jsonb_array_elements(q) e where e->>'subject' like 'Step 4:%') or exists(select 1 from jsonb_array_elements(q) e where e->>'subject' like 'TEST general%') then raise exception 'stuck queue wrong: %',q;end if;
end $$;

rollback;
