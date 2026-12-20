-- Rollback-only PostgreSQL regression for blueprint-ai-calls-cap-hold.sql. No provider calls or real payments.
-- A draft job that has used its 30 AI calls is HELD (AI_CALLS_CAP), never claimed again, its saved steps kept, and the owner
-- alerted once. A job under 30 calls is untouched.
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


 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>1 then raise exception 'first claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'start failed';end if;
 if not public.spry_save_writer_step(k,j.lease_id,'shared',sha,'{"value":1}') then raise exception 'step not saved';end if;
 -- The run paused (WRITER_RESUME, a step saved) with 29 calls used: queued again, claimable, not held.
 update public.spry_automation_jobs set ai_calls=29 where id=k;
 if public.spry_pause_assessment_job(k,j.lease_id,'WRITER_RESUME')<>'queued' then raise exception 'pause refused';end if;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>2 then raise exception 'job under 30 calls not claimed';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'second start';end if;
 if (select error_code from public.spry_automation_jobs where id=k) is not distinct from 'AI_CALLS_CAP' then raise exception 'job under 30 calls held';end if;
 -- The second run pauses (a step saved) with 30 calls used: the claim query (ai_calls<30) would never pick it up. The next claim holds it.
 if not public.spry_save_writer_step(k,j.lease_id,'part:W1,W2,W3',sha,'{"value":2}') then raise exception 'second step not saved';end if;
 update public.spry_automation_jobs set ai_calls=30 where id=k;
 if public.spry_pause_assessment_job(k,j.lease_id,'WRITER_RESUME')<>'queued' then raise exception 'pause at 30 calls refused';end if;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 if exists(select 1 from public.spry_claim_job() c where c.id=k) then raise exception 'job at 30 calls claimed';end if;
 select * into j from public.spry_automation_jobs where id=k;
 if j.state<>'queued' or j.error_code<>'AI_CALLS_CAP' or j.available_at<>'infinity' or j.lease_id is not null or j.attempt_history->-1->>'state'<>'held' or j.attempt_history->-1->>'code'<>'AI_CALLS_CAP' then raise exception 'job at 30 calls not held';end if;
 if (select count(*) from public.spry_wl_notifications where event_key='blueprint-urgent:held:'||k::text||':'||j.attempts and category='blueprint_urgent')<>1 then raise exception 'owner not alerted once';end if;
 if not exists(select 1 from public.spry_blueprint_writer_steps where job_id=k) then raise exception 'held job lost its saved steps';end if;
 -- A second claim changes nothing: one alert, one history entry.
 perform public.spry_claim_job();
 if (select count(*) from public.spry_wl_notifications where event_key='blueprint-urgent:held:'||k::text||':'||j.attempts)<>1 or jsonb_array_length((select attempt_history from public.spry_automation_jobs where id=k))<>jsonb_array_length(j.attempt_history) then raise exception 'second claim held it again';end if;
end $$;
rollback;
