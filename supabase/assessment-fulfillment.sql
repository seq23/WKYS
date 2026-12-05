-- Additive A3-C–A7 migration for seq23/WKYS; apply after A6, while paused and drained.
begin;
do $$ begin
 if not coalesce((select paused from public.spry_automation_settings where id),false) then raise exception 'pause automation before assessment fulfillment migration';end if;
 if exists(select 1 from public.spry_automation_jobs where kind='assessment_draft' and state='running') then raise exception 'drain assessment workers first';end if;
end $$;
alter table public.spry_ai_budget
 add column review_model text not null default '',
 add column review_input_microusd_per_token bigint not null default 0 check(review_input_microusd_per_token between 0 and 1000000),
 add column review_output_microusd_per_token bigint not null default 0 check(review_output_microusd_per_token between 0 and 1000000),
 add column research_daily_microusd bigint not null default 0 check(research_daily_microusd between 0 and 1000000000),
 add column brave_call_microusd bigint not null default 0 check(brave_call_microusd between 0 and 1000000000),
 add column firecrawl_call_microusd bigint not null default 0 check(firecrawl_call_microusd between 0 and 1000000000);
alter table public.spry_ai_reservations
 add column provider text not null default 'openai' check(provider in ('openai','brave','firecrawl')),
 add column purpose text not null default 'legacy',
 add column client_id uuid references public.spry_clients(id) on delete set null,
 add column assessment_revision integer,
 add column actor uuid,
 add column input_reserved bigint,
 add column output_reserved bigint,
 add column input_rate bigint,
 add column output_rate bigint,
 add column original_reserved_microusd bigint,
 add column receipt_state text not null default 'legacy' check(receipt_state in ('legacy','reserved','received','failed','uncertain','overrun')),
 add column input_reported bigint,
 add column output_reported bigint,
 add column reported_microusd bigint,
 add column reconciled_at timestamptz;
update public.spry_ai_reservations r set client_id=c.client_id from public.spry_automation_jobs j join public.spry_contacts c on c.id=j.contact_id where r.assessment_job_id=j.id;
create index spry_provider_receipts_client on public.spry_ai_reservations(client_id,created_at);
create index spry_provider_receipts_provider on public.spry_ai_reservations(provider,created_at);
create table public.spry_assessment_research_snapshots(
 id uuid primary key default gen_random_uuid(),client_id uuid not null references public.spry_clients(id) on delete cascade,
 job_id uuid not null references public.spry_automation_jobs(id),attempt integer not null check(attempt between 1 and 3),
 draft_revision integer not null,source_records jsonb not null check(jsonb_typeof(source_records)='array' and jsonb_array_length(source_records)<=3 and octet_length(source_records::text)<=100000),
 created_at timestamptz not null default now(),unique(job_id,attempt));
create table public.spry_assessment_reviews(
 id uuid primary key references public.spry_ai_reservations(id),client_id uuid not null references public.spry_clients(id) on delete cascade,
 assessment_revision integer not null,actor uuid,purpose text not null check(purpose in ('draft_review','repair_review','publication_review')),
 model text not null,report_sha256 text not null check(report_sha256 ~ '^[0-9a-f]{64}$'),proposal_sha256 text not null check(proposal_sha256 ~ '^[0-9a-f]{64}$'),
 approved_proposal boolean not null default false,verdict jsonb not null check(jsonb_typeof(verdict)='object' and octet_length(verdict::text)<=16000),created_at timestamptz not null default now());
create table public.spry_assessment_exceptions(
 id uuid primary key default gen_random_uuid(),event_key text not null unique,client_id uuid not null references public.spry_clients(id) on delete cascade,
 code text not null check(code ~ '^[A-Z0-9_]{1,96}$'),details jsonb not null default '{}' check(octet_length(details::text)<=20000),
 state text not null default 'open' check(state in ('open','reviewed','resolved')),note text not null default '',reviewed_by uuid,reviewed_at timestamptz,created_at timestamptz not null default now());
do $$ declare t text;begin foreach t in array array['spry_assessment_research_snapshots','spry_assessment_reviews','spry_assessment_exceptions'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select,insert on public.%I to service_role',t);
end loop;end $$;
grant update on public.spry_assessment_exceptions to service_role;
alter table public.spry_assessment_publications add column report_sha256 text check(report_sha256 is null or report_sha256 ~ '^[0-9a-f]{64}$'),add column export_json jsonb check(export_json is null or (jsonb_typeof(export_json)='object' and octet_length(export_json::text)<=200000)),add column research_snapshot_id uuid references public.spry_assessment_research_snapshots(id),add column review_id uuid references public.spry_assessment_reviews(id);

-- The same singleton budget lock serializes all reservations, including legacy
-- global model calls. Unknown provider fees are never assumed free. All costs
-- use owner-approved conservative USD ceilings; no invoice is inferred.
create function public.spry_reserve_assessment_provider(p_provider text,p_purpose text,p_model text,p_input bigint,p_output bigint,p_job uuid,p_lease uuid,p_client uuid,p_revision integer,p_actor uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;c public.spry_contacts%rowtype;a public.spry_assessments%rowtype;cfg public.spry_ai_budget%rowtype;cid uuid;rev integer;actor uuid;rid uuid;cost bigint;used bigint;life bigint;research_used bigint;ir bigint;orr bigint;is_model boolean;begin
 if p_provider is null or p_purpose is null or p_model is null or p_input is null or p_output is null then return null;end if;
 is_model:=p_provider='openai';
 if p_job is not null then
  select * into j from public.spry_automation_jobs where id=p_job for update;
  if not found or j.kind<>'assessment_draft' or j.state<>'running' or not j.attempt_started or p_lease is null or j.lease_id is distinct from p_lease or j.lease_until<=clock_timestamp() or j.attempts not between 1 and 3 then return null;end if;
  select * into c from public.spry_contacts where id=j.contact_id for update;
  select * into a from public.spry_assessments where client_id=c.client_id for update;
  if not found or j.dedupe_key is distinct from 'draft-v2:'||c.client_id::text or a.revision is distinct from j.draft_revision or a.draft_status<>'running' or a.status not in ('submitted','review') then return null;end if;
  if is_model and (p_purpose not in ('generation','draft_review','repair','repair_review') or j.attempt_ai_calls>=4 or j.ai_calls>=12 or exists(select 1 from public.spry_ai_reservations r where r.assessment_job_id=j.id and r.assessment_attempt=j.attempts and r.purpose=p_purpose)) then return null;end if;
  if not is_model and (p_provider not in ('brave','firecrawl') or p_purpose<>'assessment_research' or (select count(*) from public.spry_ai_reservations r where r.assessment_job_id=j.id and r.assessment_attempt=j.attempts and r.provider=p_provider)>=case when p_provider='brave' then 1 else 3 end) then return null;end if;
  cid:=a.client_id;rev:=a.revision;
 elsif p_purpose='publication_review' then
  if not is_model or p_client is null or p_revision is null or p_actor is null or not exists(select 1 from public.spry_founders where user_id=p_actor) then return null;end if;
  select * into c from public.spry_contacts where client_id=p_client for update;
  select * into a from public.spry_assessments where client_id=p_client for update;
  if not found or a.revision is distinct from p_revision or a.status not in ('submitted','review','published') or a.draft_status='running' or exists(select 1 from public.spry_automation_jobs where contact_id=c.id and kind='assessment_draft' and state='running') then return null;end if;
  cid:=p_client;rev:=p_revision;actor:=p_actor;
 elsif p_client is null and p_lease is null and p_actor is null and p_revision is null and ((p_provider='brave' and p_purpose='prospect_discovery') or (p_provider='firecrawl' and p_purpose in ('catalog_refresh','prospect_enrichment'))) then
  cid:=null;
 else return null;end if;
 if cid is not null and (a.ai_consent_at is null or c.id is null or c.stage='closed' or not exists(select 1 from public.spry_clients where id=cid and service_tier<>'suspended') or not exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid')) then return null;end if;
 select * into cfg from public.spry_ai_budget where id for update;
 if not found then return null;end if;
 -- Publication cap is lifetime per workspace, including edited/repeated attempts.
 if p_purpose='publication_review' and (select count(*) from public.spry_ai_reservations where client_id=cid and purpose='publication_review')>=3 then return null;end if;
 if is_model then
  if p_input not between 1 and 1000000 or p_output not between 1 and 6000 then return null;end if;
  if p_purpose in ('draft_review','repair_review','publication_review') and cfg.review_model<>'' then
   if p_model<>cfg.review_model then return null;end if;ir:=cfg.review_input_microusd_per_token;orr:=cfg.review_output_microusd_per_token;
  else if p_model<>cfg.model then return null;end if;ir:=cfg.input_microusd_per_token;orr:=cfg.output_microusd_per_token;end if;
  if ir<=0 or orr<=0 then return null;end if;cost:=p_input*ir+p_output*orr;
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
-- Provider usage is a conservative rate-based estimate, not an invoice. Keep
-- reservations charged even after failures, absent usage or cheaper usage.
create function public.spry_record_assessment_usage(p_id uuid,p_state text,p_input bigint,p_output bigint) returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.spry_ai_reservations%rowtype;reported bigint;actual_state text;delta bigint;begin
 if p_state is null or p_state not in ('received','failed','uncertain') or (p_input is null)<>(p_output is null) or (p_input is not null and (p_input not between 0 and 10000000 or p_output not between 0 and 10000000)) then return false;end if;
 -- Read identity first, then respect the same job -> budget -> receipt lock order.
 select * into r from public.spry_ai_reservations where id=p_id;
 if not found then return false;end if;
 if r.assessment_job_id is not null then perform 1 from public.spry_automation_jobs where id=r.assessment_job_id for update;end if;
 perform 1 from public.spry_ai_budget where id for update;
 select * into r from public.spry_ai_reservations where id=p_id for update;
 if r.receipt_state<>'reserved' then return r.receipt_state='received' and p_state='received' and r.input_reported is not distinct from p_input and r.output_reported is not distinct from p_output;end if;
 if r.provider<>'openai' and p_input is not null then return false;end if;
 reported:=case when r.provider='openai' and p_input is not null then p_input*r.input_rate+p_output*r.output_rate else null end;
 actual_state:=case when reported>r.reserved_microusd then 'overrun' else p_state end;delta:=greatest(r.reserved_microusd,coalesce(reported,0))-r.reserved_microusd;
 update public.spry_ai_reservations set receipt_state=actual_state,input_reported=p_input,output_reported=p_output,reported_microusd=reported,reserved_microusd=reserved_microusd+delta,reconciled_at=clock_timestamp() where id=p_id;
 if r.assessment_job_id is not null and delta>0 then update public.spry_automation_jobs set reserved_microusd=reserved_microusd+delta where id=r.assessment_job_id;end if;
 return actual_state=p_state;
end $$;
create function public.spry_save_assessment_research(p_job uuid,p_lease uuid,p_records jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;cid uuid;rid uuid;prior jsonb;begin
 select * into j from public.spry_automation_jobs where id=p_job for update;
 if not found or j.kind<>'assessment_draft' or j.state<>'running' or not j.attempt_started or p_lease is null or j.lease_id is distinct from p_lease or j.lease_until<=clock_timestamp() then return null;end if;
 select client_id into cid from public.spry_contacts where id=j.contact_id;
 if cid is null or p_records is null or jsonb_typeof(p_records)<>'array' or jsonb_array_length(p_records)>3 or octet_length(p_records::text)>100000 then return null;end if;
 insert into public.spry_assessment_research_snapshots(client_id,job_id,attempt,draft_revision,source_records) values(cid,j.id,j.attempts,j.draft_revision,p_records) on conflict(job_id,attempt) do nothing returning id into rid;
 if rid is null then select id,source_records into rid,prior from public.spry_assessment_research_snapshots where job_id=j.id and attempt=j.attempts;if prior is distinct from p_records then return null;end if;end if;
 return rid;
end $$;
create function public.spry_record_assessment_review(p_id uuid,p_report_sha256 text,p_proposal_sha256 text,p_approved boolean,p_verdict jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.spry_ai_reservations%rowtype;j public.spry_automation_jobs%rowtype;begin
 select * into r from public.spry_ai_reservations where id=p_id;
 if not found or r.receipt_state<>'received' or r.provider<>'openai' or r.purpose not in ('draft_review','repair_review','publication_review') or r.client_id is null or r.assessment_revision is null or p_approved is null or p_report_sha256 is null or p_report_sha256!~'^[0-9a-f]{64}$' or p_proposal_sha256 is null or p_proposal_sha256!~'^[0-9a-f]{64}$' or p_verdict is null or jsonb_typeof(p_verdict)<>'object' or p_verdict->>'version' is distinct from '1' or coalesce(p_verdict->>'verdict','') not in ('pass','fail') or jsonb_typeof(p_verdict->'findings') is distinct from 'array' or octet_length(p_verdict::text)>16000 then return null;end if;
 if jsonb_array_length(p_verdict->'findings')>12 or ((p_verdict->>'verdict'='pass')<>(jsonb_array_length(p_verdict->'findings')=0)) then return null;end if;
 if r.assessment_job_id is not null then
  select * into j from public.spry_automation_jobs where id=r.assessment_job_id for update;
  if not found or j.state<>'running' or j.attempts is distinct from r.assessment_attempt or j.draft_revision is distinct from r.assessment_revision or j.lease_until<=clock_timestamp() then return null;end if;
 end if;
 insert into public.spry_assessment_reviews(id,client_id,assessment_revision,actor,purpose,model,report_sha256,proposal_sha256,approved_proposal,verdict) values(r.id,r.client_id,r.assessment_revision,r.actor,r.purpose,r.model,p_report_sha256,p_proposal_sha256,p_approved,p_verdict) on conflict(id) do nothing;
 if not exists(select 1 from public.spry_assessment_reviews where id=p_id and report_sha256=p_report_sha256 and proposal_sha256=p_proposal_sha256 and approved_proposal=p_approved and verdict=p_verdict) then return null;end if;
 return p_id;
end $$;
-- Atomic publication of the exact reviewed bytes, proposal and structured export.
-- The old service-role entry point is revoked below; historical owner-only smoke
-- scripts can still exercise it without changing production data.
create function public.spry_publish_assessment_v2(p_client uuid,p_revision integer,p_report text,p_proposal text,p_approved boolean,p_actor uuid,p_review uuid,p_snapshot uuid,p_export jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare a public.spry_assessments%rowtype;c public.spry_contacts%rowtype;h text;ph text;begin
 select * into c from public.spry_contacts where client_id=p_client for update;
 select * into a from public.spry_assessments where client_id=p_client for update;
 if not found or c.id is null or c.stage='closed' or a.revision is distinct from p_revision or a.status not in ('submitted','review','published') or a.ai_consent_at is null or a.draft_status='running' or not exists(select 1 from public.spry_founders where user_id=p_actor) or not exists(select 1 from public.spry_clients where id=p_client and service_tier<>'suspended') or not exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid') then raise exception 'assessment publication conflict';end if;
 if exists(select 1 from public.spry_orders where contact_id=c.id and kind='implementation' and status in ('pending','paid')) then raise exception 'implementation order exists';end if;
 if p_report is null or length(p_report) not between 100 and 45000 or p_proposal is null or length(p_proposal)>20000 or p_approved is null then raise exception 'invalid publication';end if;
 h:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_report,'UTF8')),'hex');ph:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_proposal,'UTF8')),'hex');
 if not exists(select 1 from public.spry_assessment_reviews where id=p_review and client_id=p_client and assessment_revision=p_revision and actor=p_actor and purpose='publication_review' and report_sha256=h and proposal_sha256=ph and approved_proposal=p_approved and verdict->>'verdict'='pass' and verdict->'findings'='[]'::jsonb) then raise exception 'matching independent review required';end if;
 if p_export is null or jsonb_typeof(p_export)<>'object' or p_export->>'version' is distinct from '1' or p_export->>'report_sha256' is distinct from h or jsonb_typeof(p_export->'sections') is distinct from 'object' or jsonb_typeof(p_export->'financial_model') is distinct from 'object' or jsonb_typeof(p_export->'evidence') is distinct from 'array' or octet_length(p_export::text)>200000 then raise exception 'invalid export snapshot';end if;
 if p_snapshot is not null and not exists(select 1 from public.spry_assessment_research_snapshots s where s.id=p_snapshot and s.client_id=p_client and (s.draft_revision=p_revision-1 or exists(select 1 from public.spry_assessment_publications x where x.client_id=p_client and x.research_snapshot_id=s.id))) then raise exception 'research snapshot mismatch';end if;
 if p_snapshot is null and jsonb_array_length(p_export->'evidence')>0 then raise exception 'research snapshot required';end if;
 update public.spry_assessments set draft=p_report,report=p_report,proposal=p_proposal,proposal_approved=p_approved,status='published',revision=revision+1,updated_at=now() where client_id=p_client;
 insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,research_snapshot_id,review_id) values(p_client,p_report,case when p_approved then p_proposal else '' end,h,p_export,p_snapshot,p_review) on conflict(client_id) do update set report=excluded.report,proposal=excluded.proposal,report_sha256=excluded.report_sha256,export_json=excluded.export_json,research_snapshot_id=excluded.research_snapshot_id,review_id=excluded.review_id,published_at=now();
 update public.spry_contacts set stage=case when p_approved then 'proposal_issued' else 'blueprint_delivered' end,updated_at=now() where id=c.id;
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'report_publish',p_client);
end $$;
-- A6 completion must have a recorded PASS for the same job attempt and report.
create function public.spry_guard_draft_review() returns trigger language plpgsql security invoker set search_path='' as $$begin
 if new.state='done' and old.state='running' and new.kind='assessment_draft' and new.dedupe_key like 'draft-v2:%' then
 if not exists(select 1 from public.spry_assessment_reviews v join public.spry_ai_reservations r on r.id=v.id join public.spry_contacts c on c.id=new.contact_id join public.spry_assessments a on a.client_id=c.client_id where r.assessment_job_id=new.id and r.assessment_attempt=new.attempts and v.assessment_revision=new.draft_revision and v.verdict->>'verdict'='pass' and v.report_sha256=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(a.draft,'UTF8')),'hex') and exists(select 1 from public.spry_assessment_research_snapshots s where s.job_id=new.id and s.attempt=new.attempts)) then raise exception 'matching draft review and research snapshot required';end if;
 end if;return new;end $$;
create trigger spry_guard_draft_review before update of state on public.spry_automation_jobs for each row execute function public.spry_guard_draft_review();
revoke all on function public.spry_guard_draft_review() from public,anon,authenticated;
grant execute on function public.spry_guard_draft_review() to service_role;
-- Durable exception records and stable notification keys reuse the existing
-- private notification outbox. No new email platform or recipient is invented.
create function public.spry_open_assessment_exception(p_key text,p_client uuid,p_code text,p_details jsonb) returns void language plpgsql security invoker set search_path='' as $$
declare eid uuid;begin
 insert into public.spry_assessment_exceptions(event_key,client_id,code,details) values(p_key,p_client,p_code,p_details) on conflict(event_key) do nothing returning id into eid;
 if eid is not null then insert into public.spry_wl_notifications(event_key,category,target) values('assessment-exception:'||eid::text,'assessment_exception',eid) on conflict(event_key) do nothing;end if;
end $$;
create function public.spry_assessment_exception_event() returns trigger language plpgsql security invoker set search_path='' as $$
declare cid uuid;begin
 if tg_table_name='spry_automation_jobs' then
  if new.kind='assessment_draft' and new.state='failed' and old.state is distinct from new.state then select client_id into cid from public.spry_contacts where id=new.contact_id;if cid is not null then perform public.spry_open_assessment_exception('job:'||new.id::text||':'||new.attempts,cid,coalesce(nullif(new.error_code,''),'ASSESSMENT_FAILED'),jsonb_build_object('job_id',new.id,'attempt',new.attempts,'findings',coalesce(new.attempt_history->-1->'findings','[]'::jsonb)));end if;end if;
 elsif tg_table_name='spry_assessment_reviews' then
  if new.purpose='publication_review' and new.verdict->>'verdict'='fail' then perform public.spry_open_assessment_exception('review:'||new.id::text,new.client_id,'PUBLICATION_REVIEW_REJECTED',jsonb_build_object('review_id',new.id,'findings',new.verdict->'findings'));end if;
 elsif tg_table_name='spry_ai_reservations' then
  if new.client_id is not null and old.receipt_state is distinct from new.receipt_state and (new.receipt_state='overrun' or (new.purpose='publication_review' and new.receipt_state in ('failed','uncertain'))) then perform public.spry_open_assessment_exception('provider:'||new.id::text,new.client_id,case when new.receipt_state='overrun' then 'PROVIDER_USAGE_OVERRUN' else 'PUBLICATION_PROVIDER_FAILURE' end,jsonb_build_object('reservation_id',new.id,'provider',new.provider,'purpose',new.purpose,'receipt_state',new.receipt_state));end if;
 end if;return new;
end $$;
create trigger spry_assessment_job_exception after update of state on public.spry_automation_jobs for each row execute function public.spry_assessment_exception_event();
create trigger spry_assessment_review_exception after insert on public.spry_assessment_reviews for each row execute function public.spry_assessment_exception_event();
create trigger spry_assessment_usage_exception after update of receipt_state on public.spry_ai_reservations for each row execute function public.spry_assessment_exception_event();
create function public.spry_review_assessment_exception(p_id uuid,p_state text,p_note text,p_actor uuid) returns boolean language plpgsql security invoker set search_path='' as $$begin
 if p_state not in ('reviewed','resolved') or p_state is null or p_note is null or length(btrim(p_note)) not between 5 and 2000 or not exists(select 1 from public.spry_founders where user_id=p_actor) then return false;end if;
 update public.spry_assessment_exceptions set state=p_state,note=p_note,reviewed_by=p_actor,reviewed_at=now() where id=p_id and state<>'resolved';if not found then return false;end if;
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'assessment_exception_'||p_state,p_id);return true;
end $$;
create function public.spry_claim_assessment_notice() returns setof public.spry_wl_notifications language plpgsql security invoker set search_path='' as $$begin
 update public.spry_wl_notifications set state='failed' where category='assessment_exception' and state='running' and next_at<=now() and attempts>=5;
 if not exists(select 1 from public.spry_wl_notify_settings where id and enabled and cardinality(recipients)>0) then return;end if;
 return query update public.spry_wl_notifications n set state='running',attempts=n.attempts+1,lease=gen_random_uuid(),next_at=now()+interval '10 minutes' where n.id=(select q.id from public.spry_wl_notifications q where q.category='assessment_exception' and q.state in ('queued','running') and q.next_at<=now() and q.attempts<5 order by q.created_at for update skip locked limit 1) returning n.*;
end $$;
revoke execute on function public.spry_publish_assessment(uuid,integer,text,text,boolean,uuid),public.spry_reserve_assessment_ai(uuid,uuid,text,bigint,bigint) from service_role;
revoke all on function public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid),public.spry_record_assessment_usage(uuid,text,bigint,bigint),public.spry_save_assessment_research(uuid,uuid,jsonb),public.spry_record_assessment_review(uuid,text,text,boolean,jsonb),public.spry_publish_assessment_v2(uuid,integer,text,text,boolean,uuid,uuid,uuid,jsonb),public.spry_open_assessment_exception(text,uuid,text,jsonb),public.spry_assessment_exception_event(),public.spry_review_assessment_exception(uuid,text,text,uuid),public.spry_claim_assessment_notice() from public,anon,authenticated;
grant execute on function public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid),public.spry_record_assessment_usage(uuid,text,bigint,bigint),public.spry_save_assessment_research(uuid,uuid,jsonb),public.spry_record_assessment_review(uuid,text,text,boolean,jsonb),public.spry_publish_assessment_v2(uuid,integer,text,text,boolean,uuid,uuid,uuid,jsonb),public.spry_open_assessment_exception(text,uuid,text,jsonb),public.spry_assessment_exception_event(),public.spry_review_assessment_exception(uuid,text,text,uuid),public.spry_claim_assessment_notice() to service_role;
commit;
