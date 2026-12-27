-- Rollback-only PostgreSQL regression for read-usage-ledger.sql. No provider calls or real payments.
-- Proves a read is written down and counted in the money totals, never in a call allowance, never refused for a budget,
-- only under a read purpose, and only by the service role.
begin;
do $$
declare c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;a public.spry_automation_jobs%rowtype;k uuid;rid uuid;nid uuid;zid uuid;
 r public.spry_ai_reservations%rowtype;total bigint;bad text;em text:=gen_random_uuid()::text||'@example.invalid';
 sig text:='public.spry_reserve_read_usage(text,text,text,bigint,bigint,uuid)';
begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before read-usage smoke';end if;
 if has_function_privilege('anon',sig,'execute') or has_function_privilege('authenticated',sig,'execute') then raise exception 'a browser role may write usage';end if;
 if not has_function_privilege('service_role',sig,'execute') then raise exception 'the service role may not write usage';end if;
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic read-usage fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now() where client_id=w;
 perform public.spry_scan_jobs();
 select id into k from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 update public.spry_automation_settings set paused=false where id;
 select * into j from public.spry_claim_job();if j.id is distinct from k then raise exception 'claim failed';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'start failed';end if;
 select * into j from public.spry_automation_jobs where id=k;
 -- Budgets are spent: a read is still written down, because the call is being made.
 update public.spry_ai_budget set daily_microusd=1,assessment_microusd=1 where id;

 set local role service_role;
 rid:=public.spry_reserve_read_usage('gemini','word_check','gemini-2.5-flash',1000,8192,k);
 if rid is null then raise exception 'read reservation refused';end if;
 if not public.spry_record_assessment_usage(rid,'received',400,900) then raise exception 'read usage not recorded';end if;
 -- The same receipt recorded again changes nothing.
 if not public.spry_record_assessment_usage(rid,'received',400,900) then raise exception 'repeat record refused';end if;
 nid:=public.spry_reserve_read_usage('cloudflare','name_check','@cf/openai/gpt-oss-120b',2000,4000,k);
 if nid is null or not public.spry_record_assessment_usage(nid,'uncertain',null,null) then raise exception 'name check not recorded';end if;
 zid:=public.spry_reserve_read_usage('gemini','price_read','gemini-next-model',10,20,k);
 if zid is null or not public.spry_record_assessment_usage(zid,'received',0,0) then raise exception 'refused call not recorded as zero';end if;
 foreach bad in array array['tool_name_read','vendor_page_check','figure_check'] loop
  if public.spry_reserve_read_usage('gemini',bad,'gemini-2.5-flash',1,1,k) is null then raise exception 'purpose % refused',bad;end if;
 end loop;
 -- A draft's own purposes, unknown names and missing values are refused and write nothing.
 foreach bad in array array['generation','generation_part','repair','draft_review','repair_review','publication_review','research_analysis','research','anything'] loop
  if public.spry_reserve_read_usage('gemini',bad,'gemini-2.5-flash',1000,100,k) is not null then raise exception 'purpose % accepted',bad;end if;
 end loop;
 if public.spry_reserve_read_usage('openai','word_check','gemini-2.5-flash',1000,100,k) is not null then raise exception 'unknown provider accepted';end if;
 if public.spry_reserve_read_usage('gemini','word_check','bad model',1000,100,k) is not null then raise exception 'bad model accepted';end if;
 if public.spry_reserve_read_usage('gemini','word_check','gemini-2.5-flash',0,100,k) is not null then raise exception 'empty input accepted';end if;
 if public.spry_reserve_read_usage('gemini','word_check','gemini-2.5-flash',1000,64001,k) is not null then raise exception 'oversized output accepted';end if;
 if public.spry_reserve_read_usage('gemini','word_check','gemini-2.5-flash',1000,100,null) is not null then raise exception 'no job accepted';end if;
 if public.spry_reserve_read_usage('gemini','word_check','gemini-2.5-flash',1000,100,gen_random_uuid()) is not null then raise exception 'unknown job accepted';end if;
 reset role;

 if (select count(*) from public.spry_ai_reservations where assessment_job_id=k)<>6 then raise exception 'a refused read left a row';end if;
 select * into r from public.spry_ai_reservations where id=rid;
 if r.client_id is distinct from w or r.purpose<>'word_check' or r.provider<>'gemini' or r.assessment_attempt is distinct from j.attempts
  or r.input_reported<>400 or r.output_reported<>900 or r.reported_microusd<>400*1+900*3 or r.reserved_microusd<>1000*1+8192*3 or r.receipt_state<>'received' then raise exception 'word check row is wrong';end if;
 if (select reserved_microusd from public.spry_ai_reservations where id=nid)<>2000+4000 then raise exception 'name check cost is wrong';end if;
 if (select reserved_microusd from public.spry_ai_reservations where id=zid)<>10*4+20*20 then raise exception 'unknown model not priced at the upper bound';end if;
 if (select reported_microusd from public.spry_ai_reservations where id=zid)<>0 then raise exception 'refused call not zero';end if;
 select coalesce(sum(reserved_microusd),0) into total from public.spry_ai_reservations where assessment_job_id=k;
 select * into a from public.spry_automation_jobs where id=k;
 if a.reserved_microusd-j.reserved_microusd<>total then raise exception 'draft total misses reads';end if;
 if a.ai_calls<>j.ai_calls or a.attempt_ai_calls<>j.attempt_ai_calls then raise exception 'a read used a draft call';end if;
end $$;
rollback;
