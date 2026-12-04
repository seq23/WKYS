-- A6 additive migration for the existing WKYS database. Drain and pause old
-- generation before applying; never migrate while a legacy worker is running.
begin;
do $$ begin
 if not coalesce((select paused from public.spry_automation_settings where id),false) then raise exception 'pause automation before A6 migration';end if;
 if exists(select 1 from public.spry_automation_jobs where kind='assessment_draft' and state='running') then raise exception 'drain legacy assessment workers before A6 migration';end if;
end $$;
alter table public.spry_automation_jobs
 add column draft_revision integer,
 add column attempt_started boolean not null default false,
 add column attempt_ai_calls integer not null default 0 check(attempt_ai_calls between 0 and 4),
 add column ai_calls integer not null default 0 check(ai_calls between 0 and 12),
 add column reserved_microusd bigint not null default 0 check(reserved_microusd>=0),
 add column attempt_history jsonb not null default '[]' check(jsonb_typeof(attempt_history)='array' and jsonb_array_length(attempt_history)<=3);
alter table public.spry_ai_budget add column assessment_microusd bigint not null default 0 check(assessment_microusd between 0 and 1000000000);
alter table public.spry_ai_reservations add column assessment_job_id uuid references public.spry_automation_jobs(id),add column assessment_attempt integer check(assessment_attempt between 1 and 3);
grant select on public.spry_founders to service_role;
create index spry_ai_reservations_job on public.spry_ai_reservations(assessment_job_id) where assessment_job_id is not null;
-- Preserve legacy receipts. Unknown historical provider spend is not assumed
-- to be zero; interrupted legacy generation requires a founder review.
update public.spry_automation_jobs set state='skipped',error_code='LEGACY_QUEUE_REPLACED',updated_at=now() where kind='assessment_draft' and state='queued';
update public.spry_assessments set draft_status='failed',draft_error='Interrupted legacy generation requires founder review.',revision=revision+1,updated_at=now() where draft_status='running';

-- Stable one-job-per-workspace identity. Manual regeneration uses the same
-- job, never resets lifetime counters and cannot race a running worker.
create function public.spry_queue_assessment_draft(p_contact uuid,p_actor uuid) returns text language plpgsql security invoker set search_path='' as $$
declare c public.spry_contacts%rowtype; a public.spry_assessments%rowtype; j public.spry_automation_jobs%rowtype; k text; begin
 if p_actor is null or not exists(select 1 from public.spry_founders where user_id=p_actor) then return 'ineligible';end if;
 select * into c from public.spry_contacts where id=p_contact;
 if not found or c.client_id is null then return 'ineligible';end if;
 k:='draft-v2:'||c.client_id::text;
 -- Create only if no stable row exists; lock job before contact/assessment.
 insert into public.spry_automation_jobs(kind,dedupe_key,contact_id,draft_revision)
 select 'assessment_draft',k,c.id,a0.revision from public.spry_assessments a0 join public.spry_clients w on w.id=a0.client_id
 where a0.client_id=c.client_id and a0.status in ('submitted','review') and a0.ai_consent_at is not null and w.service_tier<>'suspended' and c.stage<>'closed'
 and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid') on conflict(dedupe_key) do nothing;
 select * into j from public.spry_automation_jobs where dedupe_key=k for update;
 if not found then return 'ineligible';end if;
 select * into c from public.spry_contacts where id=p_contact for update;
 select * into a from public.spry_assessments where client_id=c.client_id for update;
 if not found or j.contact_id<>c.id or k is distinct from 'draft-v2:'||c.client_id::text or c.stage='closed' or a.status not in ('submitted','review') or a.ai_consent_at is null
 or not exists(select 1 from public.spry_clients where id=c.client_id and service_tier<>'suspended')
 or not exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid') then return 'ineligible';end if;
 if j.state in ('queued','running') then return 'already_queued';end if;
 if j.attempts>=3 or j.ai_calls>=12 then return 'limit_reached';end if;
 update public.spry_automation_jobs set state='queued',draft_revision=a.revision,available_at=now(),lease_id=null,lease_until=null,attempt_started=false,updated_at=now() where id=j.id;
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'assessment_generation_queued',c.client_id);
 return 'queued';
end $$;

create function public.spry_begin_assessment_job(p_job uuid,p_lease uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;c public.spry_contacts%rowtype;a public.spry_assessments%rowtype;begin
 select * into j from public.spry_automation_jobs where id=p_job for update;
 if not found or j.kind<>'assessment_draft' or j.state<>'running' or p_lease is null or j.lease_id is distinct from p_lease or j.lease_until<=clock_timestamp() then raise exception 'assessment lease lost';end if;
 if j.attempt_started then raise exception 'assessment attempt already started';end if;
 select * into c from public.spry_contacts where id=j.contact_id for update;
 select * into a from public.spry_assessments where client_id=c.client_id for update;
 if not found or j.dedupe_key is distinct from 'draft-v2:'||c.client_id::text or j.draft_revision is distinct from a.revision or a.status not in ('submitted','review') or a.ai_consent_at is null or c.stage='closed'
 or not exists(select 1 from public.spry_clients where id=c.client_id and service_tier<>'suspended')
 or not exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid') then return null;end if;
 if j.lease_until<=clock_timestamp() then raise exception 'assessment lease lost';end if;
 update public.spry_assessments set draft_status='running',draft_error='',revision=revision+1,updated_at=now() where client_id=a.client_id returning * into a;
 update public.spry_automation_jobs set draft_revision=a.revision,attempt_started=true,updated_at=now() where id=j.id;
 return to_jsonb(a);
end $$;

-- Atomically charge the same global rolling budget AND lifetime assessment
-- allowance before provider execution. Uncertain reservations are never refunded.
create function public.spry_reserve_assessment_ai(p_job uuid,p_lease uuid,p_model text,p_input bigint,p_output bigint) returns boolean language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;cfg public.spry_ai_budget%rowtype;cost bigint;used bigint;begin
 if p_input is null or p_output is null or p_model is null or p_input not between 1 and 1000000 or p_output not between 1 and 6000 then return false;end if;
 select * into j from public.spry_automation_jobs where id=p_job for update;
 if not found or j.kind<>'assessment_draft' or j.state<>'running' or not j.attempt_started or p_lease is null or j.lease_id is distinct from p_lease or j.lease_until<=clock_timestamp() or j.attempts not between 1 and 3 or j.attempt_ai_calls>=4 or j.ai_calls>=12 then return false;end if;
 if not exists(select 1 from public.spry_contacts c join public.spry_assessments a on a.client_id=c.client_id join public.spry_clients w on w.id=c.client_id where c.id=j.contact_id and j.dedupe_key='draft-v2:'||c.client_id::text and a.revision=j.draft_revision and a.status in ('submitted','review') and a.draft_status='running' and a.ai_consent_at is not null and c.stage<>'closed' and w.service_tier<>'suspended' and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid')) then return false;end if;
 select * into cfg from public.spry_ai_budget where id for update;
 if not found or cfg.model<>p_model or cfg.input_microusd_per_token<=0 or cfg.output_microusd_per_token<=0 then return false;end if;
 cost:=p_input*cfg.input_microusd_per_token+p_output*cfg.output_microusd_per_token;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 if cost>cfg.daily_microusd-used or cost>cfg.assessment_microusd-j.reserved_microusd or j.lease_until<=clock_timestamp() then return false;end if;
 insert into public.spry_ai_reservations(model,reserved_microusd,assessment_job_id,assessment_attempt) values(p_model,cost,j.id,j.attempts);
 update public.spry_automation_jobs set ai_calls=ai_calls+1,attempt_ai_calls=attempt_ai_calls+1,reserved_microusd=reserved_microusd+cost where id=j.id;
 return true;
end $$;

-- A draft, its revision, CRM transition, audit and job receipt commit together.
-- Only the current lease may write. Expired leases can only be recovered, not
-- used to publish a result. A6 never publishes assessments automatically.
create function public.spry_finish_assessment_job(p_job uuid,p_lease uuid,p_outcome text,p_code text,p_report text,p_review text,p_findings jsonb) returns text language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;c public.spry_contacts%rowtype;a public.spry_assessments%rowtype;v text;code text;eligible boolean;verdict jsonb;begin
 if p_outcome is null or p_outcome not in ('done','retry','failed','skipped','expired') or p_code is null or p_code !~ '^[A-Z0-9_]{0,64}$' or p_findings is null or jsonb_typeof(p_findings)<>'array' then raise exception 'invalid assessment receipt';end if;
 if jsonb_array_length(p_findings)>12 or octet_length(p_findings::text)>16000 then raise exception 'invalid assessment findings';end if;
 select * into j from public.spry_automation_jobs where id=p_job for update;
 if not found or j.kind<>'assessment_draft' or j.dedupe_key not like 'draft-v2:%' or j.state<>'running' or p_lease is null or j.lease_id is distinct from p_lease or j.lease_until is null then return 'lease_lost';end if;
 if (p_outcome='expired' and j.lease_until>clock_timestamp()) or (p_outcome<>'expired' and j.lease_until<=clock_timestamp()) then return 'lease_lost';end if;
 select * into c from public.spry_contacts where id=j.contact_id for update;
 select * into a from public.spry_assessments where client_id=c.client_id for update;
 if p_outcome<>'expired' and j.lease_until<=clock_timestamp() then return 'lease_lost';end if;
 eligible:=found and j.dedupe_key='draft-v2:'||c.client_id::text and j.draft_revision=a.revision and a.status in ('submitted','review') and a.ai_consent_at is not null and c.stage<>'closed'
 and exists(select 1 from public.spry_clients where id=c.client_id and service_tier<>'suspended')
 and exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid');
 v:=p_outcome;code:=p_code;
 if not coalesce(eligible,false) then v:='skipped';code:='INTAKE_OR_ELIGIBILITY_CHANGED';
 elsif v='done' then
  if not j.attempt_started or a.draft_status<>'running' or p_report is null or length(p_report) not between 100 and 45000 or p_review is null or length(p_review)>16000 then raise exception 'invalid completed assessment';end if;
  verdict:=p_review::jsonb;
  if verdict->>'verdict' is distinct from 'pass' or verdict->'findings' is distinct from '[]'::jsonb then raise exception 'passing review required';end if;
  update public.spry_assessments set draft=p_report,ai_review=p_review,status='review',draft_status='ready',draft_error='',revision=revision+1,updated_at=now() where client_id=a.client_id;
  update public.spry_contacts set stage='founder_review',updated_at=now() where id=c.id;
  insert into public.spry_funnel_audit(action,target) values('ai_draft',a.client_id);
 elsif v in ('retry','expired') then
  if (v='retry' and code<>'MODEL_TRANSIENT') or (v='expired' and code<>'LEASE_EXPIRED') then raise exception 'invalid automatic retry';end if;
  if j.attempts<3 and j.ai_calls<12 then v:='queued';else v:='failed';code:='RETRY_LIMIT_'||code;end if;
 end if;
 if v in ('failed','skipped') and a.client_id is not null and a.revision=j.draft_revision and a.status in ('submitted','review') and (v='failed' or a.draft_status='running') then
  update public.spry_assessments set draft_status='failed',draft_error=case when v='failed' then 'Assessment generation stopped: '||code||'. Founder resolution required.' else 'Assessment generation stopped because eligibility changed.' end,revision=revision+1,updated_at=now() where client_id=a.client_id;
 end if;
 update public.spry_automation_jobs set state=v,error_code=code,receipt=case when v='done' then 'Draft saved for founder review' else '' end,
  available_at=case when v='queued' then clock_timestamp()+case when j.attempts=1 then interval '2 minutes' else interval '10 minutes' end else available_at end,
  lease_id=null,lease_until=null,attempt_started=false,updated_at=now(),
  attempt_history=attempt_history||jsonb_build_array(jsonb_build_object('attempt',j.attempts,'state',v,'code',code,'at',clock_timestamp(),'findings',p_findings)) where id=j.id;
 return v;
end $$;

create or replace function public.spry_scan_jobs() returns void language sql security invoker set search_path='' as $$
 insert into public.spry_automation_jobs(kind,dedupe_key,contact_id,draft_revision)
 select 'assessment_draft','draft-v2:'||a.client_id,c.id,a.revision from public.spry_assessments a join public.spry_contacts c on c.client_id=a.client_id join public.spry_clients w on w.id=a.client_id
 where a.status='submitted' and a.ai_consent_at is not null and a.draft_status='idle' and w.service_tier<>'suspended' and c.stage<>'closed' and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid')
 on conflict(dedupe_key) do nothing;
 insert into public.spry_automation_jobs(kind,dedupe_key,contact_id)
 select 'intake_reminder','intake:'||a.client_id||':'||n,c.id from public.spry_assessments a join public.spry_contacts c on c.client_id=a.client_id join public.spry_clients w on w.id=a.client_id cross join (values(2),(5)) t(n)
 where a.status='intake' and a.updated_at<now()-make_interval(days=>n) and w.service_tier='assessment' and c.stage<>'closed' and not c.service_email_opt_out and c.invite_status='sent' and (select email_enabled from public.spry_automation_settings where id)
 and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid')
 and (n=2 or exists(select 1 from public.spry_automation_jobs j where j.dedupe_key='intake:'||a.client_id||':2' and j.state='done' and j.updated_at<now()-interval '2 days'))
 on conflict(dedupe_key) do nothing;
 insert into public.spry_automation_jobs(kind,dedupe_key,contact_id)
 select 'report_ready','report:'||a.client_id,c.id from public.spry_assessments a join public.spry_contacts c on c.client_id=a.client_id join public.spry_clients w on w.id=a.client_id
 where a.status='published' and w.service_tier<>'suspended' and c.stage<>'closed' and not c.service_email_opt_out and c.invite_status='sent' and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid') and (select email_enabled from public.spry_automation_settings where id)
 on conflict(dedupe_key) do nothing;
$$;
-- Expired draft leases are safely recovered using the same bounded history;
-- email and legacy jobs retain their prior fail-closed review behavior.
create or replace function public.spry_claim_job() returns setof public.spry_automation_jobs language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;begin
 for j in select * from public.spry_automation_jobs where kind='assessment_draft' and dedupe_key like 'draft-v2:%' and state='running' and lease_until<=clock_timestamp() order by lease_until limit 20 for update skip locked loop
  perform public.spry_finish_assessment_job(j.id,j.lease_id,'expired','LEASE_EXPIRED','','','[]'::jsonb);
 end loop;
 update public.spry_automation_jobs set state='failed',error_code='LEASE_EXPIRED_REVIEW',updated_at=now(),lease_id=null,lease_until=null where state='running' and lease_until<=clock_timestamp() and not(kind='assessment_draft' and dedupe_key like 'draft-v2:%');
 if coalesce((select paused from public.spry_automation_settings where id),true) then return;end if;
 return query with candidate as (select id from public.spry_automation_jobs where state='queued' and available_at<=clock_timestamp() and ((kind='assessment_draft' and dedupe_key like 'draft-v2:%' and attempts<3 and ai_calls<12) or (kind<>'assessment_draft' and (select email_enabled from public.spry_automation_settings where id))) order by available_at,id for update skip locked limit 1)
 update public.spry_automation_jobs q set state='running',attempts=q.attempts+1,attempt_started=false,attempt_ai_calls=0,lease_id=gen_random_uuid(),lease_until=clock_timestamp()+interval '5 minutes',updated_at=now() from candidate where q.id=candidate.id returning q.*;
end $$;
revoke all on function public.spry_queue_assessment_draft(uuid,uuid),public.spry_begin_assessment_job(uuid,uuid),public.spry_reserve_assessment_ai(uuid,uuid,text,bigint,bigint),public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb),public.spry_scan_jobs(),public.spry_claim_job() from public,anon,authenticated;
grant execute on function public.spry_queue_assessment_draft(uuid,uuid),public.spry_begin_assessment_job(uuid,uuid),public.spry_reserve_assessment_ai(uuid,uuid,text,bigint,bigint),public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb),public.spry_scan_jobs(),public.spry_claim_job() to service_role;
commit;
