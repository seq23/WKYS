-- Owner-operated AI budgets + Cloudflare Workers AI outage fallback for seq23/WKYS.
-- Apply AFTER p1-4a-model-provider-routing.sql with job queue PAUSED and DRAINED.
-- No production/provider calls or activation in this migration.
begin;
do $$ begin
 if not coalesce((select paused from public.spry_automation_settings where id),false) then raise exception 'pause automation before AI operations migration';end if;
 if exists(select 1 from public.spry_automation_jobs where kind='assessment_draft' and state='running') then raise exception 'drain assessment jobs before AI operations migration';end if;
end $$;

-- Account ID is private metadata; only the REST API token is an encrypted secret.
alter table public.spry_ai_provider_keys
 add column account_id text check(account_id is null or account_id ~ '^[a-f0-9]{32}$');
alter table public.spry_ai_provider_keys drop constraint spry_ai_provider_keys_provider_check;
alter table public.spry_ai_provider_keys add constraint spry_ai_provider_keys_provider_check
 check(provider in ('openai','anthropic','gemini','cloudflare'));
alter table public.spry_ai_reservations drop constraint spry_ai_reservations_provider_check;
alter table public.spry_ai_reservations add constraint spry_ai_reservations_provider_check
 check(provider in ('openai','anthropic','gemini','cloudflare','brave','firecrawl'));
alter table public.spry_ai_reservations add column fallback_of uuid unique references public.spry_ai_reservations(id);
-- One fallback per primary reservation, never a chain.
create index spry_ai_fallback_of_index on public.spry_ai_reservations(fallback_of) where fallback_of is not null;

alter table public.spry_automation_jobs drop constraint if exists spry_automation_jobs_attempt_ai_calls_check;
alter table public.spry_automation_jobs add constraint spry_automation_jobs_attempt_ai_calls_check check(attempt_ai_calls between 0 and 10);
alter table public.spry_automation_jobs drop constraint if exists spry_automation_jobs_ai_calls_check;
alter table public.spry_automation_jobs add constraint spry_automation_jobs_ai_calls_check check(ai_calls between 0 and 30);

create table public.spry_ai_operations(
 id boolean primary key default true check(id), paused boolean not null default true,
 version bigint not null default 1 check(version>0),
 updated_at timestamptz not null default now(),updated_by uuid references auth.users(id));
insert into public.spry_ai_operations(id,paused) values(true,true);
create table public.spry_ai_fallback_roles(
 role text primary key check(role in ('blueprint_generation','independent_review','research_analysis')),
 provider text not null default 'cloudflare' check(provider='cloudflare'),
 model text not null check(model ~ '^@cf/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' and length(model)<=120),
 enabled boolean not null default false,
 input_rate bigint not null check(input_rate between 1 and 1000000),
 output_rate bigint not null check(output_rate between 1 and 1000000),
 version bigint not null default 1 check(version>0),
 updated_at timestamptz not null default now(),updated_by uuid references auth.users(id));
do $$ declare t text;begin foreach t in array array['spry_ai_operations','spry_ai_fallback_roles'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on table public.%I from public,anon,authenticated',t);
 execute format('grant select on table public.%I to service_role',t);
end loop;end $$;
alter table public.spry_ai_routing_audit drop constraint spry_ai_routing_audit_action_check;
alter table public.spry_ai_routing_audit add constraint spry_ai_routing_audit_action_check
 check(action in ('key_saved','key_revoked','role_assigned','cloudflare_key_saved','cloudflare_key_revoked','fallback_assigned','budget_changed'));

create function public.spry_ai_operations_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner MFA required';end if;
 select jsonb_build_object('fallbacks',coalesce((select jsonb_agg(to_jsonb(x) order by role) from public.spry_ai_fallback_roles x),'[]'::jsonb),
 'budget',(select jsonb_build_object('daily_microusd',b.daily_microusd,'assessment_microusd',b.assessment_microusd,
 'research_daily_microusd',b.research_daily_microusd,'paused',o.paused,'version',o.version,'updated_at',o.updated_at)
 from public.spry_ai_budget b join public.spry_ai_operations o on o.id=b.id where b.id),
 'cloudflare_account_id',(select k.account_id from public.spry_ai_provider_keys k where k.provider='cloudflare'),
 'cloudflare_credential',(select jsonb_build_object('provider','cloudflare','configured',k.ciphertext is not null,'hint',k.hint,'version',k.version,'updated_at',k.updated_at) from public.spry_ai_provider_keys k where k.provider='cloudflare'),
 'usage_24h',(select jsonb_build_object('reserved_microusd',coalesce(sum(r.reserved_microusd),0),
 'reported_microusd',coalesce(sum(r.reported_microusd),0),
 'uncertain_count',count(*) filter(where r.receipt_state in ('reserved','uncertain','overrun')),
 'fallback_calls',count(*) filter(where r.fallback_of is not null)) from public.spry_ai_reservations r where r.created_at>now()-interval '24 hours')) into result;
 return result;
end $$;

create function public.spry_ai_cloudflare_credential_set(p_ciphertext text,p_nonce text,p_hint text,p_account_id text,p_expected bigint,p_reason text)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare old public.spry_ai_provider_keys%rowtype;v bigint;active boolean;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner MFA required';end if;
 active:=p_ciphertext is not null;
 if p_expected is null or p_expected<0 or p_account_id !~ '^[a-f0-9]{32}$' or
 length(trim(coalesce(p_reason,'')))<12 or length(p_reason)>500 or
 (p_ciphertext is null) is distinct from (p_nonce is null) or
 (active and (p_ciphertext !~ '^[A-Za-z0-9+/]+={0,2}$' or length(p_ciphertext) not between 32 and 4096 or
 p_nonce !~ '^[A-Za-z0-9+/]+={0,2}$' or length(p_nonce) not between 16 and 64 or p_hint !~ '^[!-~]{4}$'))
 then raise exception 'invalid private Workers AI credential';end if;
 perform pg_advisory_xact_lock(hashtext('wkys-provider-cloudflare'));
 select * into old from public.spry_ai_provider_keys where provider='cloudflare' for update;
 if found then
  if old.version<>p_expected then raise exception 'stale Cloudflare key version';end if;
  update public.spry_ai_provider_keys set ciphertext=p_ciphertext,nonce=p_nonce,
   hint=case when active then p_hint else '' end,account_id=p_account_id,version=version+1,updated_at=now(),updated_by=auth.uid()
   where provider='cloudflare' returning version into v;
 else
  if p_expected<>0 then raise exception 'stale Cloudflare key version';end if;
  insert into public.spry_ai_provider_keys(provider,ciphertext,nonce,hint,account_id,updated_by)
   values('cloudflare',p_ciphertext,p_nonce,case when active then p_hint else '' end,p_account_id,auth.uid()) returning version into v;
 end if;
 insert into public.spry_ai_routing_audit(actor,action,target,version,detail,reason) values(auth.uid(),
  case when active then 'cloudflare_key_saved' else 'cloudflare_key_revoked' end,'cloudflare',v,
  jsonb_build_object('configured',active,'account_id',p_account_id,'hint',case when active then p_hint else '' end),p_reason);
 return jsonb_build_object('provider','cloudflare','configured',active,'version',v);
end $$;

create function public.spry_ai_fallback_role_set(p_role text,p_model text,p_enabled boolean,p_input_rate bigint,p_output_rate bigint,p_expected bigint,p_reason text)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare old public.spry_ai_fallback_roles%rowtype;v bigint;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner MFA required';end if;
 if p_role not in ('blueprint_generation','independent_review','research_analysis') or
 p_model !~ '^@cf/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' or length(p_model)>120 or p_enabled is null or
 p_input_rate not between 1 and 1000000 or p_output_rate not between 1 and 1000000 or p_expected is null or p_expected<0 or
 length(trim(coalesce(p_reason,'')))<12 or length(p_reason)>500 then raise exception 'invalid fallback assignment';end if;
 perform pg_advisory_xact_lock(hashtext('wkys-fallback-roles'));
 if p_enabled and not exists(select 1 from public.spry_ai_provider_keys where provider='cloudflare' and ciphertext is not null and account_id ~ '^[a-f0-9]{32}$') then
  raise exception 'configure Cloudflare Workers AI token and account ID first';end if;
 if p_enabled and p_role='independent_review' and exists(
  select 1 from public.spry_ai_fallback_roles g where g.role='blueprint_generation' and g.enabled and g.model=p_model) then
  raise exception 'fallback reviewer must differ from generator fallback';end if;
 if p_enabled and p_role='blueprint_generation' and exists(
  select 1 from public.spry_ai_fallback_roles q where q.role='independent_review' and q.enabled and q.model=p_model) then
  raise exception 'fallback generator must differ from reviewer fallback';end if;
 select * into old from public.spry_ai_fallback_roles where role=p_role for update;
 if found then
  if old.version<>p_expected then raise exception 'stale fallback version';end if;
  update public.spry_ai_fallback_roles set model=p_model,enabled=p_enabled,input_rate=p_input_rate,output_rate=p_output_rate,
   version=version+1,updated_at=now(),updated_by=auth.uid() where role=p_role returning version into v;
 else
  if p_expected<>0 then raise exception 'stale fallback version';end if;
  insert into public.spry_ai_fallback_roles(role,model,enabled,input_rate,output_rate,updated_by)
   values(p_role,p_model,p_enabled,p_input_rate,p_output_rate,auth.uid()) returning version into v;
 end if;
 insert into public.spry_ai_routing_audit(actor,action,target,version,detail,reason) values(auth.uid(),'fallback_assigned',p_role,v,
  jsonb_build_object('provider','cloudflare','model',p_model,'enabled',p_enabled,'input_rate',p_input_rate,'output_rate',p_output_rate,
  'previous_model',old.model,'previous_enabled',old.enabled),p_reason);
 return jsonb_build_object('role',p_role,'provider','cloudflare','model',p_model,'enabled',p_enabled,'version',v);
end $$;

create function public.spry_ai_operations_budget_set(p_daily bigint,p_assessment bigint,p_research bigint,p_paused boolean,p_expected bigint,p_reason text)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare old public.spry_ai_operations%rowtype;old_budget public.spry_ai_budget%rowtype;v bigint;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner MFA required';end if;
 if p_daily not between 0 and 1000000000 or p_assessment not between 0 and 1000000000 or
 p_research not between 0 and 1000000000 or p_paused is null or p_expected is null or p_expected<1 or
 length(trim(coalesce(p_reason,'')))<12 or length(p_reason)>500 or
 (not p_paused and (p_daily=0 or p_assessment=0)) then raise exception 'invalid budget or pause setting';end if;
 select * into old from public.spry_ai_operations where id for update;
 if not found or old.version<>p_expected then raise exception 'stale AI budget configuration';end if;
 select * into old_budget from public.spry_ai_budget where id for update;
 if not found then raise exception 'AI budget unavailable';end if;
 update public.spry_ai_budget set daily_microusd=p_daily,assessment_microusd=p_assessment,research_daily_microusd=p_research where id;
 update public.spry_ai_operations set paused=p_paused,version=version+1,updated_at=now(),updated_by=auth.uid() where id returning version into v;
 insert into public.spry_ai_routing_audit(actor,action,target,version,detail,reason) values(auth.uid(),'budget_changed','global',v,
  jsonb_build_object('daily_microusd',p_daily,'assessment_microusd',p_assessment,'research_daily_microusd',p_research,'paused',p_paused,
   'old_daily_microusd',old_budget.daily_microusd,'old_assessment_microusd',old_budget.assessment_microusd,
   'old_research_daily_microusd',old_budget.research_daily_microusd,'old_paused',old.paused),p_reason);
 return jsonb_build_object('version',v,'paused',p_paused);
end $$;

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
  if p_input not between 1 and 1000000 or p_output not between 1 and 6000 then return null;end if;
  role_name:=case when p_purpose in ('draft_review','repair_review','publication_review') then 'independent_review'
   when p_purpose='research_analysis' then 'research_analysis' else 'blueprint_generation' end;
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

-- Fallback is transactional and references the failed/uncertain primary.
-- A user cannot reserve arbitrary secondary work or retry a successful call.
create function public.spry_reserve_ai_cloudflare_fallback(p_primary uuid,p_model text,p_input bigint,p_output bigint,p_lease uuid)
 returns uuid language plpgsql security invoker set search_path='' as $$
declare original public.spry_ai_reservations%rowtype;previous public.spry_ai_reservations%rowtype;
 j public.spry_automation_jobs%rowtype;c public.spry_contacts%rowtype;
 a public.spry_assessments%rowtype;cfg public.spry_ai_budget%rowtype;role_cfg public.spry_ai_fallback_roles%rowtype;
 role_name text;cost bigint;used bigint;life bigint;research_used bigint;rid uuid;ops_paused boolean;begin
 if p_primary is null or p_model is null or p_input not between 1 and 1000000 or p_output not between 1 and 6000 then return null;end if;
 select * into original from public.spry_ai_reservations where id=p_primary;
 if not found or original.provider not in ('openai','anthropic','gemini') or original.receipt_state not in ('failed','uncertain')
 or original.fallback_of is not null or original.purpose not in ('generation','repair','draft_review','repair_review','publication_review','editorial_regeneration','research_analysis') then return null;end if;
 role_name:=case when original.purpose in ('draft_review','repair_review','publication_review') then 'independent_review'
 when original.purpose='research_analysis' then 'research_analysis' else 'blueprint_generation' end;
 if original.assessment_job_id is not null then
  select * into j from public.spry_automation_jobs where id=original.assessment_job_id for update;
  if not found or p_lease is null or j.lease_id is distinct from p_lease or j.state<>'running' or j.kind<>'assessment_draft'
   or not j.attempt_started or j.lease_until<=clock_timestamp() or j.attempts is distinct from original.assessment_attempt
   or j.draft_revision is distinct from original.assessment_revision or j.attempt_ai_calls>=10 or j.ai_calls>=30 then return null;end if;
  select * into c from public.spry_contacts where id=j.contact_id for update;
  select * into a from public.spry_assessments where client_id=c.client_id for update;
  if not found or c.client_id is distinct from original.client_id or a.revision is distinct from original.assessment_revision
   or a.draft_status<>'running' or a.status not in ('submitted','review') then return null;end if;
 else
  if p_lease is not null or original.actor is null or not exists(select 1 from public.spry_founders where user_id=original.actor)
  or not exists(select 1 from public.spry_blueprint_owners where user_id=original.actor) then return null;end if;
  select * into c from public.spry_contacts where client_id=original.client_id for update;
  select * into a from public.spry_assessments where client_id=original.client_id for update;
  if not found or a.revision is distinct from original.assessment_revision or a.status not in ('submitted','review','published') or a.draft_status='running' then return null;end if;
 end if;
 if c.id is null or c.stage='closed' or a.ai_consent_at is null or not exists(select 1 from public.spry_clients where id=original.client_id and service_tier<>'suspended')
 or not exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid') then return null;end if;
 select * into previous from public.spry_ai_reservations where id=p_primary for update;
 if not found or previous.receipt_state not in ('failed','uncertain') or exists(select 1 from public.spry_ai_reservations where fallback_of=p_primary) then return null;end if;
 select o.paused into ops_paused from public.spry_ai_operations o where o.id for share;
 if ops_paused is distinct from false then return null;end if;
 select * into role_cfg from public.spry_ai_fallback_roles where role=role_name;
 if not found or not role_cfg.enabled or role_cfg.provider<>'cloudflare' or role_cfg.model<>p_model then return null;end if;
 if role_name='independent_review' and exists(select 1 from public.spry_ai_fallback_roles g where g.role='blueprint_generation'
 and g.enabled and g.model=p_model) then return null;end if;
 if not exists(select 1 from public.spry_ai_provider_keys k where k.provider='cloudflare' and k.ciphertext is not null
 and k.account_id ~ '^[a-f0-9]{32}$') then return null;end if;
 select * into cfg from public.spry_ai_budget where id for update;
 if not found then return null;end if;
 cost:=p_input*role_cfg.input_rate+p_output*role_cfg.output_rate;
 if role_name='research_analysis' then
  select coalesce(sum(reserved_microusd),0) into research_used from public.spry_ai_reservations
   where (provider in ('brave','firecrawl') or purpose='research_analysis') and created_at>clock_timestamp()-interval '24 hours';
  if cost>cfg.research_daily_microusd-research_used then return null;end if;
 end if;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>clock_timestamp()-interval '24 hours';
 select coalesce(sum(reserved_microusd),0) into life from public.spry_ai_reservations where client_id=original.client_id;
 if cost>cfg.daily_microusd-used or cost>cfg.assessment_microusd-life then return null;end if;
 insert into public.spry_ai_reservations(model,reserved_microusd,assessment_job_id,assessment_attempt,provider,purpose,
 client_id,assessment_revision,actor,input_reserved,output_reserved,input_rate,output_rate,original_reserved_microusd,receipt_state,fallback_of)
 values(p_model,cost,original.assessment_job_id,original.assessment_attempt,'cloudflare',original.purpose,original.client_id,
 original.assessment_revision,original.actor,p_input,p_output,role_cfg.input_rate,role_cfg.output_rate,cost,'reserved',p_primary)
 returning id into rid;
 if j.id is not null then update public.spry_automation_jobs set reserved_microusd=reserved_microusd+cost,ai_calls=ai_calls+1,
 attempt_ai_calls=attempt_ai_calls+1 where id=j.id;end if;
 return rid;
end $$;

create or replace function public.spry_record_assessment_usage(p_id uuid,p_state text,p_input bigint,p_output bigint) returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.spry_ai_reservations%rowtype;reported bigint;actual_state text;delta bigint;begin
 if p_state is null or p_state not in ('received','failed','uncertain') or (p_input is null)<>(p_output is null) or (p_input is not null and (p_input not between 0 and 10000000 or p_output not between 0 and 10000000)) then return false;end if;
 -- Read identity first, then respect the same job -> budget -> receipt lock order.
 select * into r from public.spry_ai_reservations where id=p_id;
 if not found then return false;end if;
 if r.assessment_job_id is not null then perform 1 from public.spry_automation_jobs where id=r.assessment_job_id for update;end if;
 perform 1 from public.spry_ai_budget where id for update;
 select * into r from public.spry_ai_reservations where id=p_id for update;
 if r.receipt_state<>'reserved' then return r.receipt_state='received' and p_state='received' and r.input_reported is not distinct from p_input and r.output_reported is not distinct from p_output;end if;
 if r.provider not in ('openai','anthropic','gemini','cloudflare') and p_input is not null then return false;end if;
 reported:=case when r.provider in ('openai','anthropic','gemini','cloudflare') and p_input is not null then p_input*r.input_rate+p_output*r.output_rate else null end;
 actual_state:=case when reported>r.reserved_microusd then 'overrun' else p_state end;delta:=greatest(r.reserved_microusd,coalesce(reported,0))-r.reserved_microusd;
 update public.spry_ai_reservations set receipt_state=actual_state,input_reported=p_input,output_reported=p_output,reported_microusd=reported,reserved_microusd=reserved_microusd+delta,reconciled_at=clock_timestamp() where id=p_id;
 if r.assessment_job_id is not null and delta>0 then update public.spry_automation_jobs set reserved_microusd=reserved_microusd+delta where id=r.assessment_job_id;end if;
 return actual_state=p_state;
end $$;

create or replace function public.spry_record_assessment_review(p_id uuid,p_report_sha256 text,p_proposal_sha256 text,p_approved boolean,p_verdict jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.spry_ai_reservations%rowtype;j public.spry_automation_jobs%rowtype;begin
 select * into r from public.spry_ai_reservations where id=p_id;
 if not found or r.receipt_state<>'received' or r.provider not in ('openai','anthropic','gemini','cloudflare') or r.purpose not in ('draft_review','repair_review','publication_review') or r.client_id is null or r.assessment_revision is null or p_approved is null or p_report_sha256 is null or p_report_sha256!~'^[0-9a-f]{64}$' or p_proposal_sha256 is null or p_proposal_sha256!~'^[0-9a-f]{64}$' or p_verdict is null or jsonb_typeof(p_verdict)<>'object' or p_verdict->>'version' is distinct from '1' or coalesce(p_verdict->>'verdict','') not in ('pass','fail') or jsonb_typeof(p_verdict->'findings') is distinct from 'array' or octet_length(p_verdict::text)>16000 then return null;end if;
 if jsonb_array_length(p_verdict->'findings')>12 or ((p_verdict->>'verdict'='pass')<>(jsonb_array_length(p_verdict->'findings')=0)) then return null;end if;
 if r.assessment_job_id is not null then
  select * into j from public.spry_automation_jobs where id=r.assessment_job_id for update;
  if not found or j.state<>'running' or j.attempts is distinct from r.assessment_attempt or j.draft_revision is distinct from r.assessment_revision or j.lease_until<=clock_timestamp() then return null;end if;
 end if;
 insert into public.spry_assessment_reviews(id,client_id,assessment_revision,actor,purpose,model,report_sha256,proposal_sha256,approved_proposal,verdict) values(r.id,r.client_id,r.assessment_revision,r.actor,r.purpose,r.model,p_report_sha256,p_proposal_sha256,p_approved,p_verdict) on conflict(id) do nothing;
 if not exists(select 1 from public.spry_assessment_reviews where id=p_id and report_sha256=p_report_sha256 and proposal_sha256=p_proposal_sha256 and approved_proposal=p_approved and verdict=p_verdict) then return null;end if;
 return p_id;
end $$;

-- A legacy launch settings endpoint used direct service-role writes without
-- optimistic concurrency or private audit. Once this migration is installed,
-- all cost-setting writes must go through the owner MFA security-definer RPC.
-- The service role can still read budget evidence and reserve against limits.
create function public.spry_ai_budget_owner_write_only() returns trigger
 language plpgsql security invoker set search_path='' as $$
begin
 if current_user='service_role' then
  raise exception 'use owner MFA AI operations budget control';
 end if;
 return new;
end $$;
create trigger spry_ai_budget_owner_writes_only before update on public.spry_ai_budget
 for each row execute function public.spry_ai_budget_owner_write_only();

-- Keep all grants server-side, and owner-only metadata writes behind MFA RPCs.
revoke all on function public.spry_ai_operations_overview(),public.spry_ai_cloudflare_credential_set(text,text,text,text,bigint,text),
 public.spry_ai_fallback_role_set(text,text,boolean,bigint,bigint,bigint,text),
 public.spry_ai_operations_budget_set(bigint,bigint,bigint,boolean,bigint,text) from public,anon,authenticated;
grant execute on function public.spry_ai_operations_overview(),public.spry_ai_cloudflare_credential_set(text,text,text,text,bigint,text),
 public.spry_ai_fallback_role_set(text,text,boolean,bigint,bigint,bigint,text),
 public.spry_ai_operations_budget_set(bigint,bigint,bigint,boolean,bigint,text) to authenticated;
revoke all on function public.spry_reserve_ai_cloudflare_fallback(uuid,text,bigint,bigint,uuid) from public,anon,authenticated;
grant execute on function public.spry_reserve_ai_cloudflare_fallback(uuid,text,bigint,bigint,uuid) to service_role;
commit;
