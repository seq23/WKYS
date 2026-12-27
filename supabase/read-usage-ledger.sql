-- The small AI reads are written down too (27 Dec 2026). The word check, the tool name read and its name check, the
-- price wording read, the vendor page check and the figure check ran with no usage row, so the owner's cost records and
-- alerts left them out. Each now reserves a row here before it is sent and records the billed tokens after it, with
-- spry_record_assessment_usage (server/read-ledger.mjs).
-- One new function and nothing else: no table, column, constraint, row or existing function changes. A read is counted
-- in the money totals (the client's spend and the draft's reserved_microusd) and never in a call allowance (ai_calls,
-- attempt_ai_calls), and it is never refused for a budget: it only records a call the draft already makes.
-- Safe before or after the code: before this runs the code logs READ_USAGE_NOT_RECORDED and the read goes on; before
-- the code ships nothing calls it. Apply after review-findings-40.sql. Re-runnable.
begin;
create or replace function public.spry_reserve_read_usage(p_provider text,p_purpose text,p_model text,p_input bigint,p_output bigint,p_job uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;owner_id uuid;in_rate bigint;out_rate bigint;cost bigint;rid uuid;
begin
 if p_provider is null or p_purpose is null or p_model is null or p_input is null or p_output is null or p_job is null then return null;end if;
 if p_purpose not in ('word_check','tool_name_read','name_check','price_read','vendor_page_check','figure_check') or p_provider not in ('gemini','cloudflare')
  or p_model!~'^[@a-zA-Z0-9][@a-zA-Z0-9._:/-]{1,119}$' or p_input not between 1 and 10000000 or p_output not between 1 and 64000 then return null;end if;
 select * into j from public.spry_automation_jobs where id=p_job and kind='assessment_draft' for update;
 if not found then return null;end if;
 select c.client_id into owner_id from public.spry_contacts c where c.id=j.contact_id;
 if owner_id is null then return null;end if;
 -- Microdollars a token, rounded up to whole ones. Published paid prices per million tokens, in and out, read 27 Dec
 -- 2026: Gemini 2.5 Flash $0.30 and $2.50; Workers AI gpt-oss-120b $0.35 and $0.75. Any other model is priced at the
 -- writer's rates, an upper bound.
 if p_model='gemini-2.5-flash' then in_rate:=1;out_rate:=3;
 elsif p_model='@cf/openai/gpt-oss-120b' then in_rate:=1;out_rate:=1;
 else in_rate:=4;out_rate:=20;end if;
 cost:=p_input*in_rate+p_output*out_rate;
 insert into public.spry_ai_reservations(model,reserved_microusd,assessment_job_id,assessment_attempt,provider,purpose,
 client_id,assessment_revision,input_reserved,output_reserved,input_rate,output_rate,original_reserved_microusd,receipt_state)
 values(p_model,cost,j.id,case when j.attempts between 1 and 53 then j.attempts end,p_provider,p_purpose,
 owner_id,j.draft_revision,p_input,p_output,in_rate,out_rate,cost,'reserved')
 returning id into rid;
 update public.spry_automation_jobs set reserved_microusd=reserved_microusd+cost where id=j.id;
 return rid;
end $$;
revoke all on function public.spry_reserve_read_usage(text,text,text,bigint,bigint,uuid) from public,anon,authenticated;
grant execute on function public.spry_reserve_read_usage(text,text,text,bigint,bigint,uuid) to service_role;
insert into public.spry_schema_version(migration) values('read-usage-ledger') on conflict do nothing;
commit;
