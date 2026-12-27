-- Rollback-only PostgreSQL regression for read-usage-ledger.sql. No provider calls or real payments.
-- Proves a read is written down and counted in the money totals, never in a call allowance, never refused for a budget,
-- only under a read purpose, priced to the microdollar once a call, and only by the service role.
begin;
do $$
declare c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;a public.spry_automation_jobs%rowtype;k uuid;rid uuid;nid uuid;zid uuid;
 r public.spry_ai_reservations%rowtype;total bigint;bad text;em text:=gen_random_uuid()::text||'@example.invalid';
 sid uuid;oid uuid;cid uuid;xid uuid;tid uuid;pid uuid;mid uuid;sig text;
begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before read-usage smoke';end if;
 foreach sig in array array['public.spry_read_price(text)','public.spry_reserve_read_usage(text,text,text,bigint,bigint,uuid)',
  'public.spry_reserve_client_read_usage(text,text,text,bigint,bigint,uuid)','public.spry_record_read_usage(uuid,text,bigint,bigint,bigint)'] loop
  if has_function_privilege('anon',sig,'execute') or has_function_privilege('authenticated',sig,'execute') then raise exception 'a browser role may run %',sig;end if;
  if not has_function_privilege('service_role',sig,'execute') then raise exception 'the service role may not run %',sig;end if;
 end loop;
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
 if not public.spry_record_read_usage(rid,'received',400,900,0) then raise exception 'read usage not recorded';end if;
 -- The same receipt recorded again changes nothing; a different one is refused.
 if not public.spry_record_read_usage(rid,'received',400,900,0) then raise exception 'repeat record refused';end if;
 if public.spry_record_read_usage(rid,'received',999,999,0) then raise exception 'a second receipt was accepted';end if;
 nid:=public.spry_reserve_read_usage('cloudflare','name_check','@cf/openai/gpt-oss-120b',2000,4000,k);
 if nid is null or not public.spry_record_read_usage(nid,'uncertain',null,null,0) then raise exception 'name check not recorded';end if;
 zid:=public.spry_reserve_read_usage('gemini','price_read','gemini-next-model',10,20,k);
 if zid is null or not public.spry_record_read_usage(zid,'received',0,0,0) then raise exception 'refused call not recorded as zero';end if;
 foreach bad in array array['tool_name_read','vendor_page_check','figure_check'] loop
  if public.spry_reserve_read_usage('gemini',bad,'gemini-2.5-flash',1,1,k) is null then raise exception 'purpose % refused',bad;end if;
 end loop;
 -- The trade research search: held at 5 searches, billed at the searches it ran; more searches is a bigger bill, not an overrun.
 sid:=public.spry_reserve_read_usage('gemini','trade_research','gemini-2.5-flash',1000,4096,k);
 if sid is null or not public.spry_record_read_usage(sid,'received',400,900,2) then raise exception 'trade research not recorded';end if;
 xid:=public.spry_reserve_read_usage('gemini','trade_research','gemini-2.5-flash',1000,4096,k);
 if xid is null or not public.spry_record_read_usage(xid,'received',400,900,20) then raise exception 'extra searches read as an overrun';end if;
 -- The tool research: its search holds 5 searches, its plan and its name check hold none.
 tid:=public.spry_reserve_read_usage('gemini','tool_research_search','gemini-2.5-flash',1000,8192,k);
 if tid is null or not public.spry_record_read_usage(tid,'received',400,900,3) then raise exception 'tool search not recorded';end if;
 pid:=public.spry_reserve_read_usage('gemini','tool_research_plan','gemini-2.5-flash',1000,16384,k);
 if pid is null or not public.spry_record_read_usage(pid,'received',400,900,0) then raise exception 'research plan not recorded';end if;
 if public.spry_reserve_read_usage('cloudflare','research_name_check','@cf/openai/gpt-oss-120b',1,1,k) is null then raise exception 'research name check refused';end if;
 -- More tokens than were held is an overrun, as it is for every other call.
 oid:=public.spry_reserve_read_usage('gemini','word_check','gemini-2.5-flash',1,1,k);
 if oid is null or not public.spry_record_read_usage(oid,'received',1000,1000,0) then raise exception 'overrun receipt not written';end if;
 if public.spry_record_read_usage(gen_random_uuid(),'received',1,1,0) then raise exception 'unknown row recorded';end if;
 if public.spry_record_read_usage(nid,'received',1,null,0) or public.spry_record_read_usage(nid,'received',1,1,-1) or public.spry_record_read_usage(nid,'done',1,1,0) then raise exception 'bad receipt accepted';end if;
 -- A draft's own purposes, the intake reads, unknown names and missing values are refused and write nothing.
 foreach bad in array array['generation','generation_part','repair','draft_review','repair_review','publication_review','research_analysis','research','anything','intake_coach','trade_step'] loop
  if public.spry_reserve_read_usage('gemini',bad,'gemini-2.5-flash',1000,100,k) is not null then raise exception 'purpose % accepted',bad;end if;
 end loop;
 if public.spry_reserve_read_usage('openai','word_check','gemini-2.5-flash',1000,100,k) is not null then raise exception 'unknown provider accepted';end if;
 if public.spry_reserve_read_usage('gemini','word_check','bad model',1000,100,k) is not null then raise exception 'bad model accepted';end if;
 if public.spry_reserve_read_usage('gemini','word_check','gemini-2.5-flash',0,100,k) is not null then raise exception 'empty input accepted';end if;
 if public.spry_reserve_read_usage('gemini','word_check','gemini-2.5-flash',1000,64001,k) is not null then raise exception 'oversized output accepted';end if;
 if public.spry_reserve_read_usage('gemini','word_check','gemini-2.5-flash',1000,100,null) is not null then raise exception 'no job accepted';end if;
 if public.spry_reserve_read_usage('gemini','word_check','gemini-2.5-flash',1000,100,gen_random_uuid()) is not null then raise exception 'unknown job accepted';end if;

 -- The intake coach and the trade question step: no draft job, so the row is the workspace's.
 cid:=public.spry_reserve_client_read_usage('anthropic','intake_coach','claude-sonnet-4-6',1000,1800,w);
 if cid is null or not public.spry_record_read_usage(cid,'received',400,100,0) then raise exception 'coach not recorded';end if;
 if public.spry_reserve_client_read_usage('cloudflare','trade_step','@cf/openai/gpt-oss-120b',1,1,w) is null then raise exception 'trade step refused';end if;
 mid:=public.spry_reserve_client_read_usage('gemini','trade_step','gemini-2.5-flash',3,3,w);
 foreach bad in array array['generation','repair','draft_review','word_check','trade_research','anything'] loop
  if public.spry_reserve_client_read_usage('gemini',bad,'gemini-2.5-flash',1000,100,w) is not null then raise exception 'client purpose % accepted',bad;end if;
 end loop;
 if public.spry_reserve_client_read_usage('openai','intake_coach','gemini-2.5-flash',1000,100,w) is not null then raise exception 'unknown client provider accepted';end if;
 if public.spry_reserve_client_read_usage('gemini','intake_coach','gemini-2.5-flash',1000,100,null) is not null then raise exception 'no client accepted';end if;
 if public.spry_reserve_client_read_usage('gemini','intake_coach','gemini-2.5-flash',1000,100,gen_random_uuid()) is not null then raise exception 'unknown client accepted';end if;
 reset role;
 if (select reserved_microusd from public.spry_ai_reservations where id=mid) is distinct from 9 then raise exception 'a client read is rounded more than once';end if;

 if (select count(*) from public.spry_ai_reservations where assessment_job_id=k)<>12 then raise exception 'a refused read left a row';end if;
 select * into r from public.spry_ai_reservations where id=rid;
 -- (1000 x $0.30 + 8192 x $2.50) per million = 20780 microdollars, rounded up once for the call.
 if r.client_id is distinct from w or r.purpose<>'word_check' or r.provider<>'gemini' or r.assessment_attempt is distinct from j.attempts
  or r.input_reported<>400 or r.output_reported<>900 or r.reported_microusd<>2370 or r.reserved_microusd<>20780 or r.receipt_state<>'received' then raise exception 'word check row is wrong';end if;
 if (select reserved_microusd from public.spry_ai_reservations where id=nid)<>3700 then raise exception 'name check cost is wrong';end if;
 if (select reserved_microusd from public.spry_ai_reservations where id=zid)<>440 then raise exception 'unknown model not priced at the upper bound';end if;
 if (select reported_microusd from public.spry_ai_reservations where id=zid)<>0 then raise exception 'refused call not zero';end if;
 if (select reserved_microusd from public.spry_ai_reservations where purpose='tool_name_read' and assessment_job_id=k)<>3 then raise exception 'a small read is rounded more than once';end if;
 select * into r from public.spry_ai_reservations where id=sid;
 if r.reserved_microusd<>80540 or r.reported_microusd<>30370 or r.receipt_state<>'received' then raise exception 'search cost is wrong';end if;
 select * into r from public.spry_ai_reservations where id=xid;
 if r.reported_microusd<>282370 or r.reserved_microusd<>282370 or r.receipt_state<>'received' then raise exception 'extra searches not billed';end if;
 select * into r from public.spry_ai_reservations where id=tid;
 if r.reserved_microusd<>90780 or r.reported_microusd<>44370 then raise exception 'tool search cost is wrong';end if;
 if (select reserved_microusd from public.spry_ai_reservations where id=pid)<>41260 then raise exception 'research plan holds searches';end if;
 if (select receipt_state from public.spry_ai_reservations where id=oid)<>'overrun' then raise exception 'overrun not kept';end if;
 select coalesce(sum(reserved_microusd),0) into total from public.spry_ai_reservations where assessment_job_id=k;
 select * into a from public.spry_automation_jobs where id=k;
 if a.reserved_microusd-j.reserved_microusd<>total then raise exception 'draft total misses reads';end if;
 if a.ai_calls<>j.ai_calls or a.attempt_ai_calls<>j.attempt_ai_calls then raise exception 'a read used a draft call';end if;
 select * into r from public.spry_ai_reservations where id=cid;
 if r.client_id is distinct from w or r.assessment_job_id is not null or r.assessment_attempt is not null or r.purpose<>'intake_coach' or r.provider<>'anthropic'
  or r.assessment_revision is distinct from (select revision from public.spry_assessments where client_id=w)
  or r.reserved_microusd<>30000 or r.reported_microusd<>2700 or r.receipt_state<>'received' then raise exception 'coach row is wrong';end if;
 -- The read receipt writes read rows only.
 insert into public.spry_ai_reservations(model,reserved_microusd,provider,purpose,client_id,receipt_state) values('gemini-2.5-flash',5,'gemini','generation',w,'reserved') returning id into xid;
 set local role service_role;
 if public.spry_record_read_usage(xid,'received',1,1,0) then raise exception 'a draft row was written by the read receipt';end if;
 reset role;
 if (select receipt_state from public.spry_ai_reservations where id=xid)<>'reserved' then raise exception 'a draft row changed';end if;
end $$;
rollback;
