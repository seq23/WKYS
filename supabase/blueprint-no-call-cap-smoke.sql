-- Rollback-only PostgreSQL regression for blueprint-no-call-cap.sql and blueprint-watch-alerts.sql. No provider calls, no real payments.
-- A draft job at 30 AI calls is claimed again and never held (AI_CALLS_CAP is gone); the founder gets one calls-over alert.
-- Spend over $250 alerts once (cost-over); spend over half of what was paid alerts once (margin-low). Nothing blocks a job.
begin;
do $$
declare c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;used bigint;n public.spry_wl_notifications%rowtype;d jsonb;i integer;made integer;em text:=gen_random_uuid()::text||'@example.invalid';sha text:=repeat('a',64);
begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before this smoke test';end if;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 update public.spry_ai_budget set daily_microusd=used+100000000,assessment_microusd=10000000 where id;
 insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate) values
  ('blueprint_generation','anthropic','synthetic-writer',true,5,20),('independent_review','gemini','synthetic-checker',true,4,18)
  on conflict(role) do update set provider=excluded.provider,model=excluded.model,enabled=true,input_rate=excluded.input_rate,output_rate=excluded.output_rate;
 update public.spry_ai_operations set paused=false where id;
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic no-cap fixture','','profile','{}'::jsonb);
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
 -- The run paused with 30 AI calls used. It is queued again and the next claim takes it: nothing holds it.
 update public.spry_automation_jobs set ai_calls=30 where id=k;
 if public.spry_pause_assessment_job(k,j.lease_id,'WRITER_RESUME')<>'queued' then raise exception 'pause refused';end if;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 select * into j from public.spry_claim_job();
 if j.id is distinct from k or j.attempts<>2 then raise exception 'job at 30 AI calls was not claimed again';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'second start refused at 30 calls';end if;
 if (select error_code from public.spry_automation_jobs where id=k) is not distinct from 'AI_CALLS_CAP' then raise exception 'job at 30 calls held';end if;
 if exists(select 1 from public.spry_wl_notifications where event_key like 'blueprint-urgent:held:'||k::text||':%') then raise exception 'a hold alert was raised';end if;
 update public.spry_automation_jobs set ai_calls=45 where id=k;
 -- The founder is told once that the draft passed 30 calls, and the job is untouched by that.
 made:=public.spry_enqueue_blueprint_watch();
 if (select count(*) from public.spry_wl_notifications where event_key='blueprint-urgent:calls-over:'||k::text and category='blueprint_urgent')<>1 then raise exception 'calls-over alert missing';end if;
 if (select count(*) from public.spry_wl_notifications where event_key='blueprint-urgent:calls-over:'||k::text)<>1 then raise exception 'calls-over alert not once';end if;
 if (select state from public.spry_automation_jobs where id=k)<>'running' then raise exception 'the alert changed the job';end if;
 -- Spend: $100 alerts nothing; $300 passes $250 (cost-over) but is only 20% of the $1,500 paid; $1,100 is over half of it (margin-low).
 insert into public.spry_ai_reservations(model,reserved_microusd,client_id) values('synthetic-spend',100000000,w);
 perform public.spry_enqueue_blueprint_watch();
 if exists(select 1 from public.spry_wl_notifications where event_key in ('blueprint-urgent:cost-over:'||w::text,'blueprint-urgent:margin-low:'||w::text)) then raise exception 'alert under $250';end if;
 insert into public.spry_ai_reservations(model,reserved_microusd,client_id) values('synthetic-spend',200000000,w);
 perform public.spry_enqueue_blueprint_watch();
 if (select count(*) from public.spry_wl_notifications where event_key='blueprint-urgent:cost-over:'||w::text)<>1 then raise exception 'cost-over alert missing';end if;
 if exists(select 1 from public.spry_wl_notifications where event_key='blueprint-urgent:margin-low:'||w::text) then raise exception 'margin alert at 20%%';end if;
 insert into public.spry_ai_reservations(model,reserved_microusd,client_id) values('synthetic-spend',800000000,w);
 perform public.spry_enqueue_blueprint_watch();perform public.spry_enqueue_blueprint_watch();
 if (select count(*) from public.spry_wl_notifications where event_key='blueprint-urgent:margin-low:'||w::text)<>1 then raise exception 'margin-low alert not once';end if;
 if (select count(*) from public.spry_wl_notifications where event_key='blueprint-urgent:cost-over:'||w::text)<>1 then raise exception 'cost-over alert repeated';end if;
 -- Details are lease-bound and name the numbers.
 for i in 1..50 loop
  select * into n from public.spry_claim_blueprint_urgent();
  exit when n.id is null or n.event_key='blueprint-urgent:margin-low:'||w::text;
 end loop;
 if n.id is null then raise exception 'margin-low alert not claimable';end if;
 if public.spry_blueprint_watch_details(n.id,gen_random_uuid()) is not null then raise exception 'watch details must be lease-bound';end if;
 d:=public.spry_blueprint_watch_details(n.id,n.lease);
 if d->>'event'<>'margin-low' or (d->>'spend_microusd')::bigint<>1100000000 or (d->>'paid_cents')::bigint<>150000 then raise exception 'margin details wrong: %',d;end if;
end $$;
rollback;
