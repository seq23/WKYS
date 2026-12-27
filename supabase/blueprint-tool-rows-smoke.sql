-- Rollback-only PostgreSQL check for blueprint-tool-rows.sql: a research snapshot holds fifteen vendor rows and refuses
-- sixteen, through the real save function and the table's own check.
begin;
do $$
declare
 c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;used bigint;snap uuid;
 em text:=gen_random_uuid()::text||'@example.invalid';
 -- A version 5 live-checked record as the app saves it, with the search model's own-site yes and a page check.
 live jsonb:=jsonb_build_object('product','Synthetic Tool','source_url','https://getsynthetictool.example/pricing','provenance',
  jsonb_build_object('version',5,'source_type','live_tool_check','retrieval_provider','gemini_grounded','origin','https://getsynthetictool.example',
   'own_site',true,'page_check',jsonb_build_object('model','synthetic','line','Pro plan: USD 29 per month')));
 fifteen jsonb:=jsonb_build_array(live)||(select jsonb_agg(jsonb_build_object('n',n)) from generate_series(2,15) n);
 sixteen jsonb:=(select jsonb_agg(jsonb_build_object('n',n)) from generate_series(1,16) n);
begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before this smoke test';end if;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 update public.spry_ai_budget set daily_microusd=used+100000000,assessment_microusd=100000000 where id;
 insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate) values
  ('blueprint_generation','anthropic','synthetic-writer',true,5,20),('independent_review','gemini','synthetic-checker',true,4,18)
  on conflict(role) do update set provider=excluded.provider,model=excluded.model,enabled=true,input_rate=excluded.input_rate,output_rate=excluded.output_rate;
 update public.spry_ai_operations set paused=false where id;
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic tool-rows fixture','','profile','{}'::jsonb);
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
 if public.spry_save_assessment_research(k,j.lease_id,sixteen) is not null then raise exception 'sixteen vendor rows were accepted';end if;
 snap:=public.spry_save_assessment_research(k,j.lease_id,fifteen);
 if snap is null then raise exception 'fifteen vendor rows were refused';end if;
 if (select jsonb_array_length(source_records) from public.spry_assessment_research_snapshots where id=snap)<>15 then raise exception 'fifteen vendor rows were not stored';end if;
 if (select source_records->0 from public.spry_assessment_research_snapshots where id=snap) is distinct from live then raise exception 'a live-checked record did not come back as it was saved';end if;
 begin
  insert into public.spry_assessment_research_snapshots(client_id,job_id,attempt,draft_revision,source_records) values(w,k,99,1,sixteen);
  raise exception 'the table check accepted sixteen rows';
 exception when check_violation then null;end;
end $$;
rollback;
