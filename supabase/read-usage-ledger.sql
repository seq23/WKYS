-- The small AI reads are written down too (27 Dec 2026). The word check, the tool name read and its name check, the
-- price wording read, the vendor page check, the figure check, the trade research search, the tool research (its plan, its
-- searches and its name check), the intake coach and the trade
-- question step ran with no usage row, so the owner's cost records and alerts left them out. Each now reserves a row here
-- before it is sent and records the billed tokens after it (server/read-ledger.mjs).
-- Four new functions and nothing else: no table, column, constraint, row or existing function changes, and no budget or
-- cap value changes. A read is counted in the money totals (the client's and the day's spend, and for a draft's reads the
-- draft's reserved_microusd) and never in a call allowance (ai_calls, attempt_ai_calls), and it is never refused for a
-- budget: it only records a call that is being made anyway.
-- Safe before or after the code: before this runs the code logs READ_USAGE_NOT_RECORDED and the read goes on; before
-- the code ships nothing calls it. Apply after review-findings-40.sql. Re-runnable.
begin;
-- Price in billionths of a dollar for one token, in and out. A call is priced on these and rounded up to a whole
-- microdollar once, at its end. Published paid prices per million tokens, read 27 Dec 2026: Gemini $0.30 and $2.50
-- (gemini-2.5-flash was shut down and Google routes it to gemini-3.5-flash-lite at this price); Workers AI gpt-oss-120b
-- $0.35 and $0.75; Claude Sonnet 4.6 $3 and $15. Any other model is priced at the writer's $4 and $20.
create or replace function public.spry_read_price(p_model text) returns bigint[] language sql immutable set search_path='' as $$
 select case
  when p_model in ('gemini-2.5-flash','gemini-3.5-flash-lite') then array[300,2500]
  when p_model='@cf/openai/gpt-oss-120b' then array[350,750]
  when p_model='claude-sonnet-4-6' then array[3000,15000]
  else array[4000,20000] end::bigint[];
$$;
-- A read made for a draft job. A read that may search also holds 5 Google searches (the most query lines the trade
-- research sends; a tool research search is not told a number);
-- searches are $14 per 1,000 (Gemini 3 grounding price, read 27 Dec 2026), 14,000,000 billionths each.
create or replace function public.spry_reserve_read_usage(p_provider text,p_purpose text,p_model text,p_input bigint,p_output bigint,p_job uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;owner_id uuid;price bigint[];cost bigint;rid uuid;
begin
 if p_provider is null or p_purpose is null or p_model is null or p_input is null or p_output is null or p_job is null then return null;end if;
 if p_purpose not in ('word_check','tool_name_read','name_check','price_read','vendor_page_check','figure_check','trade_research','tool_research_plan','tool_research_search','research_name_check') or p_provider not in ('gemini','cloudflare')
  or p_model!~'^[@a-zA-Z0-9][@a-zA-Z0-9._:/-]{1,119}$' or p_input not between 1 and 10000000 or p_output not between 1 and 64000 then return null;end if;
 select * into j from public.spry_automation_jobs where id=p_job and kind='assessment_draft' for update;
 if not found then return null;end if;
 select c.client_id into owner_id from public.spry_contacts c where c.id=j.contact_id;
 if owner_id is null then return null;end if;
 price:=public.spry_read_price(p_model);
 cost:=(p_input*price[1]+p_output*price[2]+case when p_purpose in ('trade_research','tool_research_search') then 5*14000000 else 0 end+999)/1000;
 -- input_rate and output_rate are whole microdollars a token, rounded up: a label on the row, not what prices it.
 insert into public.spry_ai_reservations(model,reserved_microusd,assessment_job_id,assessment_attempt,provider,purpose,
 client_id,assessment_revision,input_reserved,output_reserved,input_rate,output_rate,original_reserved_microusd,receipt_state)
 values(p_model,cost,j.id,case when j.attempts between 1 and 53 then j.attempts end,p_provider,p_purpose,
 owner_id,j.draft_revision,p_input,p_output,(price[1]+999)/1000,(price[2]+999)/1000,cost,'reserved')
 returning id into rid;
 update public.spry_automation_jobs set reserved_microusd=reserved_microusd+cost where id=j.id;
 return rid;
end $$;
-- A read made while the buyer is still filling in the intake, so there is no draft job: the intake coach and the trade
-- question step. Written against the workspace.
create or replace function public.spry_reserve_client_read_usage(p_provider text,p_purpose text,p_model text,p_input bigint,p_output bigint,p_client uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare price bigint[];cost bigint;rid uuid;
begin
 if p_provider is null or p_purpose is null or p_model is null or p_input is null or p_output is null or p_client is null then return null;end if;
 if p_purpose not in ('intake_coach','trade_step') or p_provider not in ('gemini','cloudflare','anthropic')
  or p_model!~'^[@a-zA-Z0-9][@a-zA-Z0-9._:/-]{1,119}$' or p_input not between 1 and 10000000 or p_output not between 1 and 64000 then return null;end if;
 if not exists(select 1 from public.spry_clients where id=p_client) then return null;end if;
 price:=public.spry_read_price(p_model);
 cost:=(p_input*price[1]+p_output*price[2]+999)/1000;
 insert into public.spry_ai_reservations(model,reserved_microusd,provider,purpose,client_id,assessment_revision,
 input_reserved,output_reserved,input_rate,output_rate,original_reserved_microusd,receipt_state)
 values(p_model,cost,p_provider,p_purpose,p_client,(select a.revision from public.spry_assessments a where a.client_id=p_client),
 p_input,p_output,(price[1]+999)/1000,(price[2]+999)/1000,cost,'reserved')
 returning id into rid;
 return rid;
end $$;
-- The receipt for a read, priced from the billed tokens and searches in one sum, rounded up once. It only ever writes a
-- read's own row. It takes the same locks in the same order as spry_record_assessment_usage and, like it, never lowers
-- reserved_microusd. True means the receipt is on the row, an overrun one included. Overrun is judged on the tokens alone:
-- more searches than were held is a bigger bill, not a fault.
create or replace function public.spry_record_read_usage(p_id uuid,p_state text,p_input bigint,p_output bigint,p_searches bigint) returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.spry_ai_reservations%rowtype;price bigint[];tokens bigint;reported bigint;actual_state text;delta bigint;
begin
 if p_id is null or p_state is null or p_state not in ('received','failed','uncertain') or (p_input is null)<>(p_output is null)
  or (p_input is not null and (p_input not between 0 and 10000000 or p_output not between 0 and 10000000))
  or p_searches is null or p_searches not between 0 and 1000 then return false;end if;
 select * into r from public.spry_ai_reservations where id=p_id;
 if not found or r.purpose not in ('word_check','tool_name_read','name_check','price_read','vendor_page_check','figure_check','trade_research','tool_research_plan','tool_research_search','research_name_check','intake_coach','trade_step') then return false;end if;
 if r.assessment_job_id is not null then perform 1 from public.spry_automation_jobs where id=r.assessment_job_id for update;end if;
 perform 1 from public.spry_ai_budget where id for update;
 select * into r from public.spry_ai_reservations where id=p_id for update;
 if p_input is not null then
  price:=public.spry_read_price(r.model);
  tokens:=(p_input*price[1]+p_output*price[2]+999)/1000;
  reported:=(p_input*price[1]+p_output*price[2]+p_searches*14000000+999)/1000;
 end if;
 -- The same receipt again changes nothing; a different one is refused.
 if r.receipt_state<>'reserved' then return r.receipt_state='received' and p_state='received' and r.input_reported is not distinct from p_input and r.output_reported is not distinct from p_output and r.reported_microusd is not distinct from reported;end if;
 actual_state:=case when tokens>r.reserved_microusd then 'overrun' else p_state end;delta:=greatest(r.reserved_microusd,coalesce(reported,0))-r.reserved_microusd;
 update public.spry_ai_reservations set receipt_state=actual_state,input_reported=p_input,output_reported=p_output,reported_microusd=reported,reserved_microusd=reserved_microusd+delta,reconciled_at=clock_timestamp() where id=p_id;
 if r.assessment_job_id is not null and delta>0 then update public.spry_automation_jobs set reserved_microusd=reserved_microusd+delta where id=r.assessment_job_id;end if;
 return true;
end $$;
revoke all on function public.spry_read_price(text) from public,anon,authenticated;
revoke all on function public.spry_reserve_read_usage(text,text,text,bigint,bigint,uuid) from public,anon,authenticated;
revoke all on function public.spry_reserve_client_read_usage(text,text,text,bigint,bigint,uuid) from public,anon,authenticated;
revoke all on function public.spry_record_read_usage(uuid,text,bigint,bigint,bigint) from public,anon,authenticated;
grant execute on function public.spry_read_price(text) to service_role;
grant execute on function public.spry_reserve_read_usage(text,text,text,bigint,bigint,uuid) to service_role;
grant execute on function public.spry_reserve_client_read_usage(text,text,text,bigint,bigint,uuid) to service_role;
grant execute on function public.spry_record_read_usage(uuid,text,bigint,bigint,bigint) to service_role;
insert into public.spry_schema_version(migration) values('read-usage-ledger') on conflict do nothing;
commit;
