-- Unapplied (the coordinator applies it live): the independent checker thinks at high with a 48,000-token output cap
-- (server/ai-providers.mjs REVIEW_THINKING_LEVEL, REVIEW_MAX_OUTPUT; coordinator, 13 Dec 2026). Paid TEST p3 on b4cdbc9 used
-- 15,356 thinking tokens at high and ran out of the 16,000 cap; 48,000 is about 3x that, inside Gemini 3.1 Pro's 64K
-- output limit (at most about $0.86 of output per check call at $18 per million).
-- Changes one thing in spry_reserve_assessment_provider (last defined in supabase/blueprint-generous-urgent.sql): a Gemini
-- independent_review call may reserve up to 48,000 output tokens (was 16,000). Every other branch is copied unchanged.
begin;
create or replace function public.spry_reserve_assessment_provider(p_provider text,p_purpose text,p_model text,p_input bigint,p_output bigint,p_job uuid,p_lease uuid,p_client uuid,p_revision integer,p_actor uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;c public.spry_contacts%rowtype;a public.spry_assessments%rowtype;cfg public.spry_ai_budget%rowtype;cid uuid;rev integer;actor uuid;rid uuid;cost bigint;used bigint;life bigint;research_used bigint;ir bigint;orr bigint;is_model boolean;role_name text;role_cfg public.spry_ai_model_roles%rowtype;ops_paused boolean;begin
 if p_provider is null or p_purpose is null or p_model is null or p_input is null or p_output is null then return null;end if;
 is_model:=p_provider in ('openai','anthropic','gemini');
 if p_job is not null then
  select * into j from public.spry_automation_jobs where id=p_job for update;
  if not found or j.kind<>'assessment_draft' or j.state<>'running' or not j.attempt_started or p_lease is null or j.lease_id is distinct from p_lease or j.lease_until<=clock_timestamp() or j.attempts not between 1 and 3 then return null;end if;
  select * into c from public.spry_contacts where id=j.contact_id for update;
  select * into a from public.spry_assessments where client_id=c.client_id for update;
  if not found or j.dedupe_key is distinct from 'draft-v2:'||c.client_id::text or a.revision is distinct from j.draft_revision or a.draft_status<>'running' or a.status not in ('submitted','review') then return null;end if;
  if is_model and (p_purpose not in ('generation','draft_review','repair','repair_review','research_analysis') or j.attempt_ai_calls>=10 or j.ai_calls>=30 or exists(select 1 from public.spry_ai_reservations r where r.assessment_job_id=j.id and r.assessment_attempt=j.attempts and r.purpose=p_purpose)) then return null;end if;
  if not is_model and (p_provider not in ('brave','firecrawl') or p_purpose<>'assessment_research' or (select count(*) from public.spry_ai_reservations r where r.assessment_job_id=j.id and r.assessment_attempt=j.attempts and r.provider=p_provider)>=case when p_provider='brave' then 1 else 3 end) then return null;end if;
  cid:=a.client_id;rev:=a.revision;
 elsif p_purpose in ('publication_review','editorial_regeneration') then
  if not is_model or p_client is null or p_revision is null or p_actor is null or not exists(select 1 from public.spry_founders where user_id=p_actor) or not exists(select 1 from public.spry_blueprint_owners where user_id=p_actor) then return null;end if;
  select * into c from public.spry_contacts where client_id=p_client for update;
  select * into a from public.spry_assessments where client_id=p_client for update;
  if not found or a.revision is distinct from p_revision or a.status not in ('submitted','review','published') or a.draft_status='running' or exists(select 1 from public.spry_automation_jobs where contact_id=c.id and kind='assessment_draft' and state='running') then return null;end if;
  if p_purpose='editorial_regeneration' and not exists(
   select 1 from public.spry_blueprint_current cur join public.spry_blueprint_revisions r
   on (r.client_id,r.revision)=(cur.client_id,cur.revision)
   where cur.client_id=p_client and r.assessment_revision+1=p_revision
   and r.state in ('needs_qa','ready_for_founder_review','held','rejected')) then return null;end if;
  cid:=p_client;rev:=p_revision;actor:=p_actor;
 elsif p_client is null and p_lease is null and p_actor is null and p_revision is null and ((p_provider='brave' and p_purpose='prospect_discovery') or (p_provider='firecrawl' and p_purpose in ('catalog_refresh','prospect_enrichment'))) then
  cid:=null;
 else return null;end if;
 if cid is not null and (a.ai_consent_at is null or c.id is null or c.stage='closed' or not exists(select 1 from public.spry_clients where id=cid and service_tier<>'suspended') or not exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid')) then return null;end if;
 select o.paused into ops_paused from public.spry_ai_operations o where o.id for share;
 if ops_paused is distinct from false then return null;end if;
 select * into cfg from public.spry_ai_budget where id for update;
 if not found then return null;end if;
 -- P1.4A requires two separately metered QA receipts per edited version, plus bounded retries.
 -- Every attempt still consumes the original budget reservations, including failures.
 if p_purpose='publication_review' and ((select count(*) from public.spry_ai_reservations where client_id=cid and purpose='publication_review')>=32
 or (select count(*) from public.spry_ai_reservations where client_id=cid and purpose='publication_review' and assessment_revision=rev)>=6)
 then return null;end if;
 -- Regeneration is review-only and never applied until the founder accepts
 -- the diff. Both failed and successful provider attempts consume these limits.
 if p_purpose='editorial_regeneration' and
 ((select count(*) from public.spry_ai_reservations where client_id=cid and purpose='editorial_regeneration')>=12
 or (select count(*) from public.spry_ai_reservations where client_id=cid and purpose='editorial_regeneration' and assessment_revision=rev)>=2)
 then return null;end if;
 if is_model then
  if p_provider not in ('openai','anthropic','gemini') then return null;end if;
  if p_purpose='research_analysis' and (select count(*) from public.spry_ai_reservations where assessment_job_id=j.id and assessment_attempt=j.attempts and purpose='research_analysis')>0 then return null;end if;
  role_name:=case when p_purpose in ('draft_review','repair_review','publication_review') then 'independent_review'
   when p_purpose='research_analysis' then 'research_analysis' else 'blueprint_generation' end;
  -- Claude writing a Blueprint (generation, repair, editorial regeneration) may reserve up to 64,000 output
  -- tokens and the independent check up to 16,000 (thinking shares the cap). Every other call stays at 6,000.
  if p_input not between 1 and 1000000 or p_output not between 1 and 64000 or (p_output>6000 and not (p_provider='anthropic' and role_name='blueprint_generation') and not (p_provider='gemini' and role_name='independent_review' and p_output<=48000)) then return null;end if;
  select * into role_cfg from public.spry_ai_model_roles where role=role_name;
  if found then
   if not role_cfg.enabled or p_provider<>role_cfg.provider or p_model<>role_cfg.model then return null;end if;
   if role_name='independent_review' and exists(
    select 1 from public.spry_ai_model_roles g where g.role='blueprint_generation' and g.enabled
    and g.provider=role_cfg.provider and g.model=role_cfg.model) then return null;end if;
   ir:=role_cfg.input_rate;orr:=role_cfg.output_rate;
  else
   -- Legacy OpenAI env configuration remains valid only when the role is NOT
   -- configured in the private dashboard. Pricing still comes from DB budget.
   if p_provider<>'openai' or p_purpose='research_analysis' then return null;end if;
   if p_purpose in ('draft_review','repair_review','publication_review') and cfg.review_model<>'' then
    if p_model<>cfg.review_model then return null;end if;ir:=cfg.review_input_microusd_per_token;orr:=cfg.review_output_microusd_per_token;
   else
    if p_model<>cfg.model then return null;end if;ir:=cfg.input_microusd_per_token;orr:=cfg.output_microusd_per_token;
   end if;
  end if;
  if ir<=0 or orr<=0 then return null;end if;cost:=p_input*ir+p_output*orr;
  if role_name='research_analysis' then
   select coalesce(sum(reserved_microusd),0) into research_used from public.spry_ai_reservations
   where (provider in ('brave','firecrawl') or purpose='research_analysis') and created_at>clock_timestamp()-interval '24 hours';
   if cost>cfg.research_daily_microusd-research_used then return null;end if;
  end if;
 else
  if p_input<>0 or p_output<>0 or p_model<>p_provider then return null;end if;
  cost:=case when p_provider='brave' then cfg.brave_call_microusd else cfg.firecrawl_call_microusd end;
  if cost<=0 then return null;end if;
  select coalesce(sum(reserved_microusd),0) into research_used from public.spry_ai_reservations where provider in ('brave','firecrawl') and created_at>clock_timestamp()-interval '24 hours';
  if cost>cfg.research_daily_microusd-research_used then return null;end if;
 end if;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>clock_timestamp()-interval '24 hours';
 if cost>cfg.daily_microusd-used then return null;end if;
 if cid is not null then
  select coalesce(sum(reserved_microusd),0) into life from public.spry_ai_reservations where client_id=cid;
  if cost>cfg.assessment_microusd-life then return null;end if;
 end if;
 if p_job is not null and j.lease_until<=clock_timestamp() then return null;end if;
 insert into public.spry_ai_reservations(model,reserved_microusd,assessment_job_id,assessment_attempt,provider,purpose,client_id,assessment_revision,actor,input_reserved,output_reserved,input_rate,output_rate,original_reserved_microusd,receipt_state)
 values(p_model,cost,p_job,case when p_job is not null then j.attempts else null end,p_provider,p_purpose,cid,rev,actor,p_input,p_output,ir,orr,cost,'reserved') returning id into rid;
 if p_job is not null then update public.spry_automation_jobs set reserved_microusd=reserved_microusd+cost,ai_calls=ai_calls+case when is_model then 1 else 0 end,attempt_ai_calls=attempt_ai_calls+case when is_model then 1 else 0 end where id=p_job;end if;
 return rid;
end $$;

commit;
