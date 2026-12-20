-- Rollback-only PostgreSQL regression for blueprint-writer-resume.sql. No provider calls or real payments.
-- A draft job saves its finished writer steps (lease-bound), pauses when a step does not fit in the run (WRITER_RESUME) or
-- the rolling daily AI budget refused a call (AI_DAILY_CAP_WAIT), and a pause is a free attempt within its bounds
-- (cap_waits at most 30; writer pauses until 60 minutes of run time, or the 20-pause loop guard, then HELD). A pause the
-- database has no record for is refused.
begin;
do $$
declare c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;used bigint;r uuid;cp jsonb;em text:=gen_random_uuid()::text||'@example.invalid';sha text:=repeat('a',64);
begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before writer-resume smoke';end if;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 update public.spry_ai_budget set daily_microusd=used+100000000,assessment_microusd=10000000 where id;
 insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate) values
  ('blueprint_generation','anthropic','synthetic-writer',true,5,20),('independent_review','gemini','synthetic-checker',true,4,18)
  on conflict(role) do update set provider=excluded.provider,model=excluded.model,enabled=true,input_rate=excluded.input_rate,output_rate=excluded.output_rate;
 update public.spry_ai_operations set paused=false where id;
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic writer-resume fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now() where client_id=w;
 perform public.spry_scan_jobs();
 select id into k from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 update public.spry_automation_settings set paused=false where id;

 -- Attempt 1: a saved step is lease-bound and keyed; a pause with a step saved in the attempt requeues for free.
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>1 then raise exception 'first claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'start failed';end if;
 if public.spry_save_writer_step(k,gen_random_uuid(),'shared',sha,'{"value":1}') then raise exception 'step saved without the lease';end if;
 if public.spry_save_writer_step(k,j.lease_id,'anything',sha,'{"value":1}') then raise exception 'unknown step key saved';end if;
 if public.spry_save_writer_step(k,j.lease_id,'shared','not-a-sha','{"value":1}') then raise exception 'step saved without an input hash';end if;
 if public.spry_writer_checkpoint(k,gen_random_uuid()) is not null then raise exception 'checkpoint read without the lease';end if;
 if public.spry_writer_checkpoint(k,j.lease_id)<>'{}'::jsonb then raise exception 'fresh job has saved steps';end if;
 if not public.spry_save_writer_step(k,j.lease_id,'shared',sha,'{"value":1}') or not public.spry_save_writer_step(k,j.lease_id,'part:W1,W2,W3',sha,'{"value":2}') then raise exception 'step not saved';end if;
 if public.spry_pause_assessment_job(k,j.lease_id,'SOMETHING_ELSE')<>'refused' then raise exception 'unknown pause reason accepted';end if;
 if public.spry_pause_assessment_job(k,gen_random_uuid(),'WRITER_RESUME')<>'lease_lost' then raise exception 'pause without the lease';end if;
 if public.spry_pause_assessment_job(k,j.lease_id,'WRITER_RESUME')<>'queued' then raise exception 'writer pause with a saved step refused';end if;
 select * into j from public.spry_automation_jobs where id=k;
 if j.state<>'queued' or j.writer_pauses<>1 or j.lease_id is not null or j.attempt_history->-1->>'state'<>'paused' or j.attempt_history->-1->>'code'<>'WRITER_RESUME' then raise exception 'writer pause not recorded';end if;

 -- Attempt 2: the saved steps carry over; the daily budget refuses a call, the database records it, and the job waits an hour.
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>2 then raise exception 'second claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'second start';end if;
 cp:=public.spry_writer_checkpoint(k,j.lease_id);
 if cp->'shared'->>'sha'<>sha or cp->'part:W1,W2,W3'->'doc'->>'value'<>'2' then raise exception 'saved steps lost across attempts';end if;
 if public.spry_pause_assessment_job(k,j.lease_id,'AI_DAILY_CAP_WAIT')<>'refused' then raise exception 'cap wait with no cap refusal accepted';end if;
 update public.spry_ai_budget set daily_microusd=1 where id;
 if public.spry_reserve_assessment_provider('anthropic','generation','synthetic-writer',50000,64000,k,j.lease_id,null,null,null) is not null then raise exception 'call past the daily budget reserved';end if;
 if (select cap_blocked_attempt from public.spry_automation_jobs where id=k) is distinct from 2 then raise exception 'daily-cap refusal not recorded';end if;
 if public.spry_pause_assessment_job(k,j.lease_id,'AI_DAILY_CAP_WAIT')<>'queued' then raise exception 'cap wait refused';end if;
 select * into j from public.spry_automation_jobs where id=k;
 if j.cap_waits<>1 or j.available_at<clock_timestamp()+interval '59 minutes' or j.attempt_history->-1->>'code'<>'AI_DAILY_CAP_WAIT' then raise exception 'cap wait not an hour';end if;
 update public.spry_ai_budget set daily_microusd=used+100000000 where id;

 -- Attempt 3: a paid call and no step saved in the attempt: the writer pause is refused (no progress, no free attempt).
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>3 then raise exception 'third claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'third start';end if;
 if public.spry_pause_assessment_job(k,j.lease_id,'AI_DAILY_CAP_WAIT')<>'refused' then raise exception 'stale cap refusal reused';end if;
 r:=public.spry_reserve_assessment_provider('anthropic','generation','synthetic-writer',50000,64000,k,j.lease_id,null,null,null);
 if r is null or not public.spry_record_assessment_usage(r,'received',1000,1000) then raise exception 'third attempt call';end if;
 if public.spry_pause_assessment_job(k,j.lease_id,'WRITER_RESUME')<>'refused' then raise exception 'writer pause with no progress accepted';end if;
 if not public.spry_save_writer_step(k,j.lease_id,'finish',sha,'{"value":3}') then raise exception 'finish step';end if;
 if public.spry_pause_assessment_job(k,j.lease_id,'WRITER_RESUME')<>'queued' then raise exception 'writer pause after progress refused';end if;

 -- Attempt 4: three paused attempts were free, so a fourth claim, reservation and retry are allowed (before: no claim past 3).
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>4 then raise exception 'claim after three pauses refused';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'fourth start';end if;
 if public.spry_reserve_assessment_provider('anthropic','generation','synthetic-writer',50000,64000,k,j.lease_id,null,null,null) is null then raise exception 'reservation after free pauses refused';end if;
 if public.spry_finish_assessment_job(k,j.lease_id,'retry','MODEL_TRANSIENT','','','[]')<>'queued' then raise exception 'first real failure not retried';end if;

 -- Attempt 5: at 30 cap waits a cap wait is refused; a run that saved a step resumes.
 update public.spry_automation_jobs set available_at='-infinity',cap_waits=30 where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>5 then raise exception 'fifth claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'fifth start';end if;
 if (select attempt_began_at from public.spry_automation_jobs where id=k) is null then raise exception 'attempt start time not recorded';end if;
 update public.spry_ai_budget set daily_microusd=1 where id;
 if public.spry_reserve_assessment_provider('anthropic','generation','synthetic-writer',50000,64000,k,j.lease_id,null,null,null) is not null then raise exception 'bounded cap call reserved';end if;
 if public.spry_pause_assessment_job(k,j.lease_id,'AI_DAILY_CAP_WAIT')<>'refused' then raise exception 'thirty-first cap wait accepted';end if;
 update public.spry_ai_budget set daily_microusd=used+100000000 where id;
 if not public.spry_save_writer_step(k,j.lease_id,'draft:0',sha,'{"value":4}') then raise exception 'draft step';end if;
 -- 59 min 45 s spent before, 5 s in this attempt (the database's clock): about 59 min 50 s, under the ceiling.
 update public.spry_automation_jobs set writer_ms=3600000-15000,attempt_began_at=clock_timestamp()-interval '5 seconds' where id=k;
 if public.spry_pause_assessment_job(k,j.lease_id,'WRITER_RESUME')<>'queued' then raise exception 'job under the 60-minute ceiling not resumed';end if;
 if (select writer_ms from public.spry_automation_jobs where id=k) not between 3600000-10000 and 3600000-1 then raise exception 'writer time not accumulated';end if;

 -- Attempt 6 (blueprint-writer-progress.sql): the job has already written for longer than 60 minutes, but this run saved a new
 -- step, so it RESUMES: progress, not minutes, decides.
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>6 then raise exception 'sixth claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'sixth start';end if;
 if not public.spry_save_writer_step(k,j.lease_id,'draft:1',sha,'{"value":5}') then raise exception 'draft 1 step';end if;
 -- 2 s under 60 minutes before, 5 s in this attempt: past 60 minutes.
 update public.spry_automation_jobs set writer_ms=3600000-2000,attempt_began_at=clock_timestamp()-interval '5 seconds' where id=k;
 if public.spry_pause_assessment_job(k,j.lease_id,'WRITER_RESUME')<>'queued' then raise exception 'job with progress past 60 minutes not resumed';end if;
 if (select error_code from public.spry_automation_jobs where id=k)='WRITER_CEILING' then raise exception 'job with progress held on minutes';end if;

 -- Attempt 7: a run that saved NO new step (and paid nothing) is HELD: not failed, never claimed again, its steps kept, the owner alerted.
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>7 then raise exception 'seventh claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'seventh start';end if;
 if public.spry_pause_assessment_job(k,j.lease_id,'WRITER_RESUME')<>'held' then raise exception 'run with no new step not held';end if;
 select * into j from public.spry_automation_jobs where id=k;
 if j.state<>'queued' or j.error_code<>'WRITER_CEILING' or j.available_at<>'infinity' or j.lease_id is not null or j.attempt_history->-1->>'state'<>'held' then raise exception 'held job not recorded as held';end if;
 if not exists(select 1 from public.spry_wl_notifications where event_key='blueprint-urgent:held:'||k::text||':7' and category='blueprint_urgent') then raise exception 'owner not alerted for a held job';end if;
 if not exists(select 1 from public.spry_blueprint_writer_steps where job_id=k) then raise exception 'held job lost its saved steps';end if;
 if exists(select 1 from public.spry_claim_job() c where c.id=k) then raise exception 'held job claimed';end if;

 -- The 20-pause loop guard holds the job too, even though this run saved a step.
 update public.spry_automation_jobs set available_at='-infinity',writer_ms=0,writer_pauses=20 where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>8 then raise exception 'eighth claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'eighth start';end if;
 if not public.spry_save_writer_step(k,j.lease_id,'draft:2',sha,'{"value":6}') then raise exception 'draft 2 step';end if;
 if public.spry_pause_assessment_job(k,j.lease_id,'WRITER_RESUME')<>'held' then raise exception 'pause past the loop guard not held';end if;

 -- The job ends: its saved steps (client text) are deleted with it.
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k then raise exception 'ninth claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'ninth start';end if;
 insert into public.spry_ai_reservations(model,reserved_microusd,assessment_job_id,assessment_attempt) values('synthetic-paid-try',1,k,j.attempts); -- a try that spent money counts (blueprint-paid-tries.sql)
 if public.spry_finish_assessment_job(k,j.lease_id,'failed','MODEL_PROVIDER_REJECTED','','','[]')<>'failed' then raise exception 'job not failed';end if;
 if exists(select 1 from public.spry_blueprint_writer_steps where job_id=k) then raise exception 'saved steps kept after the job ended';end if;
 if has_table_privilege('anon','public.spry_blueprint_writer_steps','select') or has_function_privilege('authenticated','public.spry_pause_assessment_job(uuid,uuid,text)','execute') then raise exception 'writer steps reachable by a client role';end if;
end $$;
rollback;
