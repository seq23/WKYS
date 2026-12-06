-- Rollback-only PostgreSQL regression for blueprint-retry-allowance.sql. No provider calls or real payments.
-- Replays the paid TEST run on 12b7acb (6 Dec 2026, owner profile, 8 workflows) with its real token counts and the
-- harness rates (5 and 20 microUSD a token) under its $10 per-Blueprint budget: four writer calls billed, a fifth ended
-- with no answer (MODEL_TRANSIENT). Before the fix, attempt 2's first writer call was refused (the five worst cases,
-- $9.67, were summed); now it is reserved, while a call in flight and the unknown fifth call still count at their worst
-- case, so a call that would pass the ceiling is still refused.
begin;
do $$
declare c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;used bigint;r uuid;em text:=gen_random_uuid()::text||'@example.invalid';begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before retry-allowance smoke';end if;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 update public.spry_ai_budget set daily_microusd=used+100000000,assessment_microusd=10000000 where id;
 insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate) values
  ('blueprint_generation','anthropic','synthetic-writer',true,5,20),('independent_review','gemini','synthetic-checker',true,4,18)
  on conflict(role) do update set provider=excluded.provider,model=excluded.model,enabled=true,input_rate=excluded.input_rate,output_rate=excluded.output_rate;
 update public.spry_ai_operations set paused=false where id;
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic retry-allowance fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now() where client_id=w;
 perform public.spry_scan_jobs();
 select id into k from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 update public.spry_automation_settings set paused=false where id;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>1 then raise exception 'first claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'start failed';end if;
 -- Attempt 1: the shared call and three part calls billed (real tokens of the run); reservations $1.53 + 3 x $1.88.
 r:=public.spry_reserve_assessment_provider('anthropic','generation','synthetic-writer',50000,64000,k,j.lease_id,null,null,null);
 if r is null or not public.spry_record_assessment_usage(r,'received',11282,32908) then raise exception 'shared call';end if;
 r:=public.spry_reserve_assessment_provider('anthropic','generation_part','synthetic-writer',120000,64000,k,j.lease_id,null,null,null);
 if r is null or not public.spry_record_assessment_usage(r,'received',25457,34435) then raise exception 'part 1';end if;
 r:=public.spry_reserve_assessment_provider('anthropic','generation_part','synthetic-writer',120000,64000,k,j.lease_id,null,null,null);
 if r is null or not public.spry_record_assessment_usage(r,'received',25466,52616) then raise exception 'part 2';end if;
 r:=public.spry_reserve_assessment_provider('anthropic','generation_part','synthetic-writer',120000,64000,k,j.lease_id,null,null,null);
 if r is null or not public.spry_record_assessment_usage(r,'received',25466,58569) then raise exception 'part 3';end if;
 -- The fifth call (the rewrite, $2.50 reserved) ended with no answer: its spend is unknown, so it stays at its worst case.
 r:=public.spry_reserve_assessment_provider('anthropic','repair','synthetic-writer',244000,64000,k,j.lease_id,null,null,null);
 if r is null or not public.spry_record_assessment_usage(r,'uncertain',null,null) then raise exception 'unknown call';end if;
 if public.spry_finish_assessment_job(k,j.lease_id,'retry','MODEL_TRANSIENT','','','[]')<>'queued' then raise exception 'transient not retried';end if;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>2 then raise exception 'second claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'second start';end if;
 -- Billed $4.01 + unknown $2.50 = $6.51 counted, $3.49 left: the retry's first writer call ($1.53) fits.
 -- Before the fix $9.67 was counted and this call was refused (BUDGET_OR_LEASE_BLOCKED).
 if public.spry_reserve_assessment_provider('anthropic','generation','synthetic-writer',50000,64000,k,j.lease_id,null,null,null) is null then raise exception 'retry after one transient failure refused by worst cases of billed calls';end if;
 -- The ceiling still holds: with that call in flight at its worst case, $1.96 is left, and a $2.28 call is refused.
 -- (Were the in-flight or unknown call counted at zero, it would fit.)
 if public.spry_reserve_assessment_provider('anthropic','generation_part','synthetic-writer',200000,64000,k,j.lease_id,null,null,null) is not null then raise exception 'call past the per-Blueprint ceiling reserved';end if;
 -- Rows keep the original reservation for the cost comparison; only the checks read billed amounts.
 if (select sum(reserved_microusd) from public.spry_ai_reservations where assessment_job_id=k)<>11200000 then raise exception 'reservation rows changed';end if;
end $$;
rollback;
