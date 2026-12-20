-- Rollback-only PostgreSQL regression for blueprint-richer-limits.sql. No provider calls or real payments. One attempt
-- of the split writer may reserve one 'generation' call, six 'generation_part' calls (five before
-- blueprint-finishing-part.sql, which the acceptance run applies first) and two 'repair' calls, and not one more of any; the retry gate and the size limits carry the new numbers.
begin;
do $$
declare c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;used bigint;i integer;em text:=gen_random_uuid()::text||'@example.invalid';begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before richer-limits smoke';end if;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 update public.spry_ai_budget set daily_microusd=used+100000000,assessment_microusd=100000000 where id;
 insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate) values
  ('blueprint_generation','anthropic','synthetic-writer',true,5,20),('independent_review','gemini','synthetic-checker',true,4,18)
  on conflict(role) do update set provider=excluded.provider,model=excluded.model,enabled=true,input_rate=excluded.input_rate,output_rate=excluded.output_rate;
 update public.spry_ai_operations set paused=false where id;
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic richer-limits fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now() where client_id=w;
 perform public.spry_scan_jobs();
 select id into k from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 update public.spry_automation_settings set paused=false where id;
 select * into j from public.spry_claim_job();if j.id is distinct from k then raise exception 'claim failed';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'start failed';end if;
 if public.spry_reserve_assessment_provider('anthropic','generation','synthetic-writer',1000,64000,k,j.lease_id,null,null,null) is null then raise exception 'shared writer call refused';end if;
 if public.spry_reserve_assessment_provider('anthropic','generation','synthetic-writer',1000,64000,k,j.lease_id,null,null,null) is not null then raise exception 'second shared writer call reserved';end if;
 for i in 1..7 loop if public.spry_reserve_assessment_provider('anthropic','generation_part','synthetic-writer',1000,64000,k,j.lease_id,null,null,null) is null then raise exception 'part call % refused',i;end if;end loop;
 if public.spry_reserve_assessment_provider('anthropic','generation_part','synthetic-writer',1000,64000,k,j.lease_id,null,null,null) is not null then raise exception 'eighth part call reserved';end if;
 for i in 1..2 loop if public.spry_reserve_assessment_provider('anthropic','repair','synthetic-writer',1000,64000,k,j.lease_id,null,null,null) is null then raise exception 'repair call % refused',i;end if;end loop;
 if public.spry_reserve_assessment_provider('anthropic','repair','synthetic-writer',1000,64000,k,j.lease_id,null,null,null) is not null then raise exception 'third repair call reserved';end if;
 if public.spry_reserve_assessment_provider('gemini','draft_review','synthetic-checker',1000,16000,k,j.lease_id,null,null,null) is null then raise exception 'check refused after the writer calls';end if;
 if (select attempt_ai_calls from public.spry_automation_jobs where id=k)<>11 then raise exception 'attempt call count is not 11';end if;
 -- Thirteen calls in one attempt fit (cap 14); the job has no total call cap (blueprint-no-call-cap.sql).
 update public.spry_automation_jobs set attempt_ai_calls=13 where id=k;
 if public.spry_reserve_assessment_provider('gemini','repair_review','synthetic-checker',1000,16000,k,j.lease_id,null,null,null) is null then raise exception 'fourteenth call refused';end if;
 -- blueprint-writer-resume.sql widens the attempt ceiling by free pauses (3+writer_pauses+cap_waits); the call-count gate is gone (blueprint-no-call-cap.sql).
 -- blueprint-paid-tries.sql adds free (unpaid) tries to the allowance too; the call-count gate is gone (blueprint-no-call-cap.sql).
 if pg_get_functiondef('public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb)'::regprocedure) !~ 'j\.attempts<3[^\n]* and j\.ai_calls< 1000000' then raise exception 'retry gate still counts calls (blueprint-no-call-cap.sql removes the 30-call gate)';end if;
 if not exists(select 1 from pg_constraint where conrelid='public.spry_blueprint_revisions'::regclass and pg_get_constraintdef(oid) like '%length(report) <= 340000%') then raise exception 'revision report limit not 340000';end if;
 if not exists(select 1 from pg_constraint where conrelid='public.spry_assessment_publications'::regclass and pg_get_constraintdef(oid) like '%1000000%') then raise exception 'publication export limit not 1000000';end if;
end $$;
rollback;
