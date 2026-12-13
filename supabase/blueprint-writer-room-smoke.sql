-- Rollback-only PostgreSQL regression for blueprint-writer-room.sql. No provider calls or real payments. Claude writing a
-- Blueprint may reserve 96,000 output tokens and not one more, money is reserved for all of them before the call, the
-- per-Blueprint budget still refuses a call whose full worst case does not fit (one microUSD short), and the per-purpose
-- call cap is unchanged ('generation' once an attempt).
begin;
do $$
declare c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;used bigint;rid uuid;em text:=gen_random_uuid()::text||'@example.invalid';
 full_call constant bigint:=1000*5+96000*20;begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before writer-room smoke';end if;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 -- One microUSD short of a full 96,000-token writer call at the harness rates (5 and 20 microUSD a token).
 update public.spry_ai_budget set daily_microusd=used+100000000,assessment_microusd=full_call-1 where id;
 insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate) values
  ('blueprint_generation','anthropic','synthetic-writer',true,5,20),('independent_review','gemini','synthetic-checker',true,4,18)
  on conflict(role) do update set provider=excluded.provider,model=excluded.model,enabled=true,input_rate=excluded.input_rate,output_rate=excluded.output_rate;
 update public.spry_ai_operations set paused=false where id;
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic writer-room fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now() where client_id=w;
 perform public.spry_scan_jobs();
 select id into k from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 update public.spry_automation_settings set paused=false where id;
 select * into j from public.spry_claim_job();if j.id is distinct from k then raise exception 'claim failed';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'start failed';end if;
 -- The budget still bounds the bigger call: one microUSD short of its worst case is refused, nothing reserved.
 if public.spry_reserve_assessment_provider('anthropic','generation','synthetic-writer',1000,96000,k,j.lease_id,null,null,null) is not null then raise exception 'writer reserved past the per-Blueprint budget';end if;
 if exists(select 1 from public.spry_ai_reservations where assessment_job_id=k) then raise exception 'refused call left a reservation';end if;
 update public.spry_ai_budget set assessment_microusd=full_call where id;
 -- Over the output cap: refused even with room in the budget.
 if public.spry_reserve_assessment_provider('anthropic','generation','synthetic-writer',1000,96001,k,j.lease_id,null,null,null) is not null then raise exception 'Claude writer reserved past 96000 output tokens';end if;
 -- At the cap and exactly within the budget: accepted, and the money reserved covers every output token.
 rid:=public.spry_reserve_assessment_provider('anthropic','generation','synthetic-writer',1000,96000,k,j.lease_id,null,null,null);
 if rid is null then raise exception 'Claude writer refused at 96000';end if;
 if (select reserved_microusd from public.spry_ai_reservations where id=rid)<>full_call then raise exception 'writer reservation does not cover its 96000 output cap';end if;
 -- The per-purpose cap is unchanged: a second shared writer call in the same attempt is refused, budget or not.
 update public.spry_ai_budget set assessment_microusd=100000000 where id;
 if public.spry_reserve_assessment_provider('anthropic','generation','synthetic-writer',1000,96000,k,j.lease_id,null,null,null) is not null then raise exception 'second shared writer call reserved';end if;
 -- The check keeps its own cap (48000 since review-high-thinking.sql).
 if public.spry_reserve_assessment_provider('gemini','draft_review','synthetic-checker',1000,48001,k,j.lease_id,null,null,null) is not null then raise exception 'Gemini checker reserved past 48000 output tokens';end if;
end $$;
rollback;
