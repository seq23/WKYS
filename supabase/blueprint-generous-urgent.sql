-- Generous Blueprint writing and the URGENT alarm (her rulings 5 Dec 2026, wkys brain Settled decisions).
-- Additive and re-runnable: replaces three functions in place, adds two functions, one trigger. No table,
-- row or grant on existing data changes.
-- 1. spry_reserve_assessment_provider: Claude writing a Blueprint may reserve up to 64,000 output tokens
--    (adaptive thinking at high effort and the whole Blueprint share max_tokens); the independent check
--    (Gemini Pro, whose thinking bills as output) up to 16,000. Everything else stays at 6,000. Money is
--    still reserved for every token before the call, so a call can never bill past its reservation.
-- 2. spry_claim_job: a draft attempt's lease is 14 minutes (was 5): a generous write plus its check
--    and one revision fit inside it, and the scheduler's 15-minute cron run outlives it.
-- 3. A draft job that ends 'failed' (after at most 2 automatic retries, or at once when a retry cannot
--    help) queues one 'blueprint_urgent' alarm. A paid, submitted Blueprint that has not started, or a
--    queued draft that has waited 20 minutes past its start time (paused automation, dead scheduler
--    lane), queues one too, and so does a finished draft still waiting on her review 48 hours after payment
--    (once per Blueprint). The alarm does not depend on the founder notification settings: it is
--    claimed by spry_claim_blueprint_urgent and sent to SPRY_URGENT_ALERT_TO only.
-- 4. The paid-order welcome email carries the 72-hour promise (see the end of this file).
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
  if p_input not between 1 and 1000000 or p_output not between 1 and 64000 or (p_output>6000 and not (p_provider='anthropic' and role_name='blueprint_generation') and not (p_provider='gemini' and role_name='independent_review' and p_output<=16000)) then return null;end if;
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

create or replace function public.spry_claim_job() returns setof public.spry_automation_jobs language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;begin
 for j in select * from public.spry_automation_jobs where kind='assessment_draft' and dedupe_key like 'draft-v2:%' and state='running' and lease_until<=clock_timestamp() order by lease_until limit 20 for update skip locked loop
  perform public.spry_finish_assessment_job(j.id,j.lease_id,'expired','LEASE_EXPIRED','','','[]'::jsonb);
 end loop;
 update public.spry_automation_jobs set state='failed',error_code='LEASE_EXPIRED_REVIEW',updated_at=now(),lease_id=null,lease_until=null where state='running' and lease_until<=clock_timestamp() and not(kind='assessment_draft' and dedupe_key like 'draft-v2:%');
 if coalesce((select paused from public.spry_automation_settings where id),true) then return;end if;
 return query with candidate as (select id from public.spry_automation_jobs where state='queued' and available_at<=clock_timestamp() and ((kind='assessment_draft' and dedupe_key like 'draft-v2:%' and attempts<3 and ai_calls<12) or (kind<>'assessment_draft' and (select email_enabled from public.spry_automation_settings where id))) order by available_at,id for update skip locked limit 1)
 update public.spry_automation_jobs q set state='running',attempts=q.attempts+1,attempt_started=false,attempt_ai_calls=0,lease_id=gen_random_uuid(),lease_until=clock_timestamp()+interval '14 minutes',updated_at=now() from candidate where q.id=candidate.id returning q.*;
end $$;

-- One alarm per failed draft attempt. Inserted in the same transaction as the failure, so a failure
-- can never be recorded without its alarm.
create or replace function public.spry_blueprint_urgent_on_failure() returns trigger language plpgsql security invoker set search_path='' as $$begin
 if new.kind='assessment_draft' and new.state='failed' and old.state is distinct from 'failed' then
  insert into public.spry_wl_notifications(event_key,category,target) values('blueprint-urgent:failed:'||new.id::text||':'||new.attempts,'blueprint_urgent',new.id) on conflict(event_key) do nothing;
 end if;return new;end $$;
drop trigger if exists spry_blueprint_urgent_on_failure on public.spry_automation_jobs;
create trigger spry_blueprint_urgent_on_failure after update of state on public.spry_automation_jobs for each row execute function public.spry_blueprint_urgent_on_failure();

-- Stalls: work that should be moving and is not. Each stall alarms once per job attempt or assessment revision.
create or replace function public.spry_enqueue_blueprint_stalls() returns integer language plpgsql security invoker set search_path='' as $$
declare n integer:=0;m integer;begin
 insert into public.spry_wl_notifications(event_key,category,target)
 select 'blueprint-urgent:stalled:'||j.id::text||':'||j.attempts,'blueprint_urgent',j.id from public.spry_automation_jobs j
 where j.kind='assessment_draft' and j.state='queued' and j.available_at<clock_timestamp()-interval '20 minutes'
 on conflict(event_key) do nothing;get diagnostics m=row_count;n:=n+m;
 insert into public.spry_wl_notifications(event_key,category,target)
 select 'blueprint-urgent:not-started:'||a.client_id::text||':'||a.revision,'blueprint_urgent',a.client_id from public.spry_assessments a join public.spry_contacts c on c.client_id=a.client_id join public.spry_clients w on w.id=a.client_id
 where a.status='submitted' and a.draft_status='idle' and a.updated_at<clock_timestamp()-interval '30 minutes' and w.service_tier<>'suspended' and c.stage<>'closed'
 and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid')
 and not exists(select 1 from public.spry_automation_jobs j where j.kind='assessment_draft' and j.contact_id=c.id and j.state in ('queued','running'))
 on conflict(event_key) do nothing;get diagnostics m=row_count;n:=n+m;
 -- Review reminder: a finished draft has waited on her review and the client paid over 48 hours ago, so the 72-hour
 -- promise (counted from the intake answers, which come after payment) has 24 hours or less left at most. One per
 -- Blueprint, ever: the key carries no revision, so a regenerated draft never alarms twice.
 insert into public.spry_wl_notifications(event_key,category,target)
 select 'blueprint-urgent:review-waiting:'||a.client_id::text,'blueprint_urgent',a.client_id from public.spry_assessments a join public.spry_contacts c on c.client_id=a.client_id join public.spry_clients w on w.id=a.client_id
 where a.status='review' and a.draft_status='ready' and w.service_tier<>'suspended' and c.stage<>'closed'
 and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid' and o.paid_at<clock_timestamp()-interval '48 hours')
 on conflict(event_key) do nothing;get diagnostics m=row_count;n:=n+m;
 return n;
end $$;

-- Claims one alarm. Never gated on the founder notification settings. An alarm that could not be sent
-- after 8 tries is marked failed (the scheduler lane then reports failed on every tick while it exists).
create or replace function public.spry_claim_blueprint_urgent() returns setof public.spry_wl_notifications language plpgsql security invoker set search_path='' as $$begin
 update public.spry_wl_notifications set state='failed' where category='blueprint_urgent' and state='running' and next_at<=now() and attempts>=8;
 return query update public.spry_wl_notifications n set state='running',attempts=n.attempts+1,lease=gen_random_uuid(),next_at=now()+interval '5 minutes' where n.id=(select q.id from public.spry_wl_notifications q where q.category='blueprint_urgent' and q.state in ('queued','running') and q.next_at<=now() and q.attempts<8 order by q.created_at for update skip locked limit 1) returning n.*;
end $$;

-- What the alarm says: which order, what failed. Lease-bound; no intake answers, no contact details.
create or replace function public.spry_blueprint_urgent_details(p_id uuid,p_lease uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare n public.spry_wl_notifications%rowtype;j public.spry_automation_jobs%rowtype;cid uuid;o public.spry_orders%rowtype;a public.spry_assessments%rowtype;kind text;begin
 select * into n from public.spry_wl_notifications where id=p_id and category='blueprint_urgent' and state='running' and lease=p_lease;
 if not found then return null;end if;
 kind:=split_part(n.event_key,':',2);
 if kind in ('failed','stalled') then
  select * into j from public.spry_automation_jobs where id=n.target;
  select client_id into cid from public.spry_contacts where id=j.contact_id;
 else cid:=n.target;end if;
 select * into a from public.spry_assessments where client_id=cid;
 select o2.* into o from public.spry_orders o2 join public.spry_contacts c on c.id=o2.contact_id where c.client_id=cid and o2.kind='assessment' and o2.status='paid' order by o2.paid_at desc nulls last limit 1;
 return jsonb_build_object('event',kind,'event_key',n.event_key,'client_id',cid,'order_id',o.id,'paid_at',o.paid_at,
  'job_id',j.id,'job_state',j.state,'attempts',j.attempts,'error_code',coalesce(j.error_code,''),
  'codes',coalesce((select jsonb_agg(x->>'code') from jsonb_array_elements(coalesce(j.attempt_history,'[]'::jsonb)) x),'[]'::jsonb),
  'assessment_status',a.status,'draft_status',a.draft_status,'submitted_at',a.updated_at,'queued_since',j.available_at);
end $$;

-- 4. The paid-order email states the promise (her words 5 Dec 2026: "let customers know their blueprint will be
--    available in up to 72 hours"). Replaces only the old step-3 sentence, and only while it is unedited, so a
--    wording she changed in the founder console is never overwritten. Template text only; no customer row changes.
update public.spry_campaign_templates set updated_at=now(),body=replace(body,
 '3. We write your Blueprint, a person on our team reviews it, and we email you when it is ready.',
 '3. We aim to have your Blueprint ready within 72 hours of receiving your intake answers; that is a target, not a guarantee. Every Blueprint is reviewed by a senior member of our team before it reaches you, and we email you when it is ready.')
where kind='assessment_welcome' and position('3. We write your Blueprint, a person on our team reviews it, and we email you when it is ready.' in body)>0;

-- 5. The Blueprint-ready email in plain words (buyer walk 5 Dec 2026: it read "personalized self-service implementation
--    roadmap and included strategy consultation options"). Same guard as step 4: only while the shipped text is unedited.
update public.spry_campaign_templates set updated_at=now(),body=$ready$Your SPRY AI Blueprint is ready. A senior member of our team has reviewed it, and it is waiting in your private workspace.

Sign in to read it, or download the PDF and the workflow and financial workbook to share with your team.

Your purchase includes an optional 45-minute strategy consultation at no additional charge, subject to availability. You can request it from your Blueprint page.$ready$
where kind='blueprint_ready' and body='Your reviewed SPRY AI Blueprint is available in your private portal. Sign in to access your personalized self-service implementation roadmap and included strategy consultation options.';

revoke all on function public.spry_blueprint_urgent_on_failure(),public.spry_enqueue_blueprint_stalls(),public.spry_claim_blueprint_urgent(),public.spry_blueprint_urgent_details(uuid,uuid) from public,anon,authenticated;
grant execute on function public.spry_enqueue_blueprint_stalls(),public.spry_claim_blueprint_urgent(),public.spry_blueprint_urgent_details(uuid,uuid) to service_role;
commit;

-- 6. Team voice (her words 5 Dec 2026: "make it sound like a larger team not just me"). Where steps 4 and 5 already
--    ran with the founder sentence, swap only that sentence; a wording she edited in the founder console is untouched.
update public.spry_campaign_templates set updated_at=now(),body=replace(body,'Every Blueprint is reviewed personally by our founder before it reaches you, and we email you when it is ready.','Every Blueprint is reviewed by a senior member of our team before it reaches you, and we email you when it is ready.')
where kind='assessment_welcome' and position('Every Blueprint is reviewed personally by our founder before it reaches you, and we email you when it is ready.' in body)>0;
update public.spry_campaign_templates set updated_at=now(),body=replace(body,'Your SPRY AI Blueprint is ready. Our founder has reviewed it personally, and it is waiting in your private workspace.','Your SPRY AI Blueprint is ready. A senior member of our team has reviewed it, and it is waiting in your private workspace.')
where kind='blueprint_ready' and position('Your SPRY AI Blueprint is ready. Our founder has reviewed it personally, and it is waiting in your private workspace.' in body)>0;
