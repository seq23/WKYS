-- Rollback-only PostgreSQL regression. Run with the existing management API
-- while the runtime is paused and drained. No provider calls or real payments.
begin;
do $$
declare c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;oldlease uuid;used bigint;em text:=gen_random_uuid()::text||'@example.invalid';v text;begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before A6 smoke';end if;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 if used>999999000 then raise exception 'budget smoke requires headroom';end if;
 update public.spry_ai_budget set daily_microusd=used+1000,assessment_microusd=12,model='synthetic-a6',input_microusd_per_token=1,output_microusd_per_token=1 where id;
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic A6 fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now() where client_id=w;
 perform public.spry_scan_jobs();perform public.spry_scan_jobs();
 if (select count(*) from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text)<>1 then raise exception 'duplicate scanner job';end if;
 select id into k from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 if exists(select 1 from public.spry_claim_job()) then raise exception 'paused claim';end if;
 update public.spry_automation_settings set paused=false where id;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>1 then raise exception 'first claim';end if;
 oldlease:=j.lease_id;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'start failed';end if;
 for i in 1..4 loop if not public.spry_reserve_assessment_ai(k,j.lease_id,'synthetic-a6',1,1) then raise exception 'reservation failed';end if;end loop;
 if public.spry_reserve_assessment_ai(k,j.lease_id,'synthetic-a6',1,1) then raise exception 'attempt limit bypass';end if;
 if public.spry_finish_assessment_job(k,j.lease_id,'retry','MODEL_TRANSIENT','','','[]')<>'queued' then raise exception 'transient not retried';end if;
 if (select available_at from public.spry_automation_jobs where id=k)<=clock_timestamp() then raise exception 'backoff missing';end if;
 if public.spry_finish_assessment_job(k,oldlease,'done','',repeat('fixture ',20),'{"verdict":"pass","findings":[]}','[]')<>'lease_lost' then raise exception 'stale lease accepted';end if;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>2 or j.lease_id=oldlease then raise exception 'second claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'second start';end if;
 if not public.spry_reserve_assessment_ai(k,j.lease_id,'synthetic-a6',1,1) then raise exception 'retry reservation';end if;
 if public.spry_reserve_assessment_ai(k,j.lease_id,'synthetic-a6',3,1) then raise exception 'lifetime cost limit bypass';end if;
 oldlease:=j.lease_id;
 update public.spry_automation_jobs set lease_until=clock_timestamp()-interval '1 second' where id=k;
 -- Keep paused so the claim only performs crash reconciliation, not unrelated work.
 update public.spry_automation_settings set paused=true where id;
 perform public.spry_claim_job();
 if (select state from public.spry_automation_jobs where id=k)<>'queued' then raise exception 'expired lease not recovered';end if;
 if public.spry_finish_assessment_job(k,oldlease,'done','',repeat('fixture ',20),'{"verdict":"pass","findings":[]}','[]')<>'lease_lost' then raise exception 'expired lease accepted';end if;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 update public.spry_automation_settings set paused=false where id;
 select * into j from public.spry_claim_job();if j.id is distinct from k or j.attempts<>3 then raise exception 'last claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'last start';end if;
 -- The last try spends money (blueprint-paid-tries.sql: only a try with a paid reservation counts against the 3).
 if not public.spry_reserve_assessment_ai(k,j.lease_id,'synthetic-a6',1,1) then raise exception 'last reservation';end if;
 if public.spry_finish_assessment_job(k,j.lease_id,'retry','MODEL_TRANSIENT','','','[]')<>'failed' then raise exception 'retry cap not enforced';end if;
 if not exists(select 1 from public.spry_automation_jobs where id=k and state='failed' and attempts=3 and ai_calls=6 and reserved_microusd=12 and free_tries=0 and jsonb_array_length(attempt_history)=3) then raise exception 'durable receipt mismatch';end if;
 if not exists(select 1 from public.spry_assessments where client_id=w and draft_status='failed' and status='submitted') then raise exception 'terminal failure not escalated';end if;
 if (select count(*) from public.spry_ai_reservations where assessment_job_id=k)<>6 then raise exception 'reservation history mismatch';end if;
 perform public.spry_scan_jobs();if (select count(*) from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text)<>1 then raise exception 'scanner reset lifetime';end if;
 -- A try that spent nothing (a setup fault at $0) is queued again and does not count (her yes 19 Dec 2026).
 c:=public.spry_capture(gen_random_uuid(),'free-'||em,'Synthetic free-try fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,'free-'||em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now() where client_id=w;
 perform public.spry_scan_jobs();select id into k from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 select * into j from public.spry_claim_job();if j.id is distinct from k then raise exception 'free-try claim';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'free-try start';end if;
 if public.spry_finish_assessment_job(k,j.lease_id,'failed','BUDGET_OR_LEASE_BLOCKED','','','[]')<>'queued' then raise exception 'a $0 try was not queued again';end if;
 if not exists(select 1 from public.spry_automation_jobs where id=k and state='queued' and attempts=1 and free_tries=1 and (attempt_history->0->>'free')::boolean) then raise exception 'free try not recorded';end if;
 if exists(select 1 from public.spry_assessments where client_id=w and draft_status='failed') then raise exception 'a free try failed the draft';end if;
end $$;
set local role authenticated;
do $$ begin
 begin perform public.spry_claim_job();raise exception 'browser claim allowed';exception when insufficient_privilege then null;end;
 begin perform public.spry_reserve_assessment_ai(gen_random_uuid(),gen_random_uuid(),'synthetic-a6',1,1);raise exception 'browser reservation allowed';exception when insufficient_privilege then null;end;
 begin perform 1 from public.spry_automation_jobs;raise exception 'browser job reads allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
