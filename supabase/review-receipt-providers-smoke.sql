-- Rollback-only PostgreSQL regression for review-receipt-providers.sql. No provider calls or real payments.
-- Proves a non-OpenAI checker's verdict is recorded: Gemini (and Claude) reviews return their receipt instead of the
-- trigger raising 'review receipt context mismatch'; a reservation not yet received is still refused.
begin;
do $$
declare c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;used bigint;rid uuid;em text:=gen_random_uuid()::text||'@example.invalid';v jsonb:='{"version":1,"verdict":"pass","findings":[]}';h text:=repeat('a',64);begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before writer-output smoke';end if;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 update public.spry_ai_budget set daily_microusd=used+100000000,assessment_microusd=100000000 where id;
 insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate) values
  ('blueprint_generation','anthropic','synthetic-writer',true,5,20),('independent_review','gemini','synthetic-checker',true,4,18)
  on conflict(role) do update set provider=excluded.provider,model=excluded.model,enabled=true,input_rate=excluded.input_rate,output_rate=excluded.output_rate;
 update public.spry_ai_operations set paused=false where id;
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic writer-output fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now() where client_id=w;
 perform public.spry_scan_jobs();
 select id into k from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 update public.spry_automation_settings set paused=false where id;
 select * into j from public.spry_claim_job();if j.id is distinct from k then raise exception 'claim failed';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'start failed';end if;
 -- Gemini checker: reserved, received, recorded.
 rid:=public.spry_reserve_assessment_provider('gemini','draft_review','synthetic-checker',1000,3000,k,j.lease_id,null,null,null);
 if rid is null then raise exception 'gemini review reservation refused';end if;
 -- Not yet received: still refused (null), never recorded.
 if public.spry_record_assessment_review(rid,h,encode(sha256(convert_to('','UTF8')),'hex'),false,v) is not null then raise exception 'unreceived review recorded';end if;
 if not public.spry_record_assessment_usage(rid,'received',1000,1600) then raise exception 'gemini usage not recorded';end if;
 if public.spry_record_assessment_review(rid,h,encode(sha256(convert_to('','UTF8')),'hex'),false,v) is distinct from rid then raise exception 'gemini review receipt refused';end if;
 if not exists(select 1 from public.spry_assessment_reviews where id=rid and model='synthetic-checker') then raise exception 'gemini review row missing';end if;
 -- Claude as checker: same.
 update public.spry_ai_model_roles set provider='anthropic',model='synthetic-claude-checker' where role='independent_review';
 rid:=public.spry_reserve_assessment_provider('anthropic','repair_review','synthetic-claude-checker',1000,3000,k,j.lease_id,null,null,null);
 if rid is null then raise exception 'claude review reservation refused';end if;
 if not public.spry_record_assessment_usage(rid,'received',1000,1600) then raise exception 'claude usage not recorded';end if;
 if public.spry_record_assessment_review(rid,h,encode(sha256(convert_to('','UTF8')),'hex'),false,v) is distinct from rid then raise exception 'claude review receipt refused';end if;
end $$;
rollback;
