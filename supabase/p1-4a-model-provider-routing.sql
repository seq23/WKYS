-- P1.4A extension: owner-managed multi-provider routing (no deployment/secret mutation).
-- Apply AFTER p1-4a-founder-editorial.sql, with AI jobs PAUSED and DRAINED.
begin;
do $$ begin
 if not coalesce((select paused from public.spry_automation_settings where id),false) then raise exception 'pause automation before AI routing migration';end if;
 if exists(select 1 from public.spry_automation_jobs where kind='assessment_draft' and state='running') then raise exception 'drain AI jobs before routing migration';end if;
end $$;

create table public.spry_ai_provider_keys (
 provider text primary key check(provider in ('openai','anthropic','gemini')),
 ciphertext text,nonce text,hint text not null default '',
 version bigint not null default 1 check(version>0),
 updated_at timestamptz not null default now(),updated_by uuid references auth.users(id),
 check((ciphertext is null and nonce is null and hint='') or
 (ciphertext ~ '^[A-Za-z0-9+/]+={0,2}$' and length(ciphertext) between 32 and 4096
 and nonce ~ '^[A-Za-z0-9+/]+={0,2}$' and length(nonce) between 16 and 64 and hint ~ '^[!-~]{4}$'))
);
create table public.spry_ai_model_roles (
 role text primary key check(role in ('blueprint_generation','independent_review','research_analysis')),
 provider text not null check(provider in ('openai','anthropic','gemini')),
 model text not null check(model ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{1,119}$'),
 enabled boolean not null default false,
 input_rate bigint not null check(input_rate between 1 and 1000000),
 output_rate bigint not null check(output_rate between 1 and 1000000),
 version bigint not null default 1 check(version>0),
 updated_at timestamptz not null default now(),updated_by uuid references auth.users(id)
);
create table public.spry_ai_routing_audit(
 id bigint generated always as identity primary key,actor uuid not null references auth.users(id),
 action text not null check(action in ('key_saved','key_revoked','role_assigned')),
 target text not null,version bigint not null,detail jsonb not null,
 reason text not null check(length(reason) between 12 and 500),created_at timestamptz not null default now(),
 check(octet_length(detail::text)<=2000)
);
create function public.spry_ai_routing_audit_immutable() returns trigger language plpgsql set search_path='' as $$ begin raise exception 'AI routing audit is append-only';end $$;
create trigger spry_ai_routing_audit_no_update before update or delete on public.spry_ai_routing_audit for each row execute function public.spry_ai_routing_audit_immutable();
-- Explicit deny by default. The worker's service role reads ciphertext only to
-- decrypt in RAM using a separate Cloudflare secret. Owners receive metadata
-- exclusively via scoped security-definer RPCs, never raw table access.
do $$ declare t text;begin foreach t in array array['spry_ai_provider_keys','spry_ai_model_roles','spry_ai_routing_audit'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on table public.%I from public,anon,authenticated',t);
end loop;end $$;
grant select on public.spry_ai_provider_keys,public.spry_ai_model_roles to service_role;

create function public.spry_ai_provider_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner MFA required';end if;
 return jsonb_build_object('roles',coalesce((select jsonb_agg(to_jsonb(r) order by r.role) from public.spry_ai_model_roles r),'[]'::jsonb),
 'providers',coalesce((select jsonb_agg(jsonb_build_object('provider',k.provider,'configured',k.ciphertext is not null,'hint',k.hint,'version',k.version,'updated_at',k.updated_at) order by k.provider) from public.spry_ai_provider_keys k),'[]'::jsonb));
end $$;
create function public.spry_ai_provider_key_set(p_provider text,p_ciphertext text,p_nonce text,p_hint text,p_expected bigint,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare old public.spry_ai_provider_keys%rowtype;v bigint;active boolean;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner MFA required';end if;
 if p_provider not in ('openai','anthropic','gemini') or p_expected is null or p_expected<0
 or length(trim(coalesce(p_reason,'')))<12 or length(p_reason)>500 then raise exception 'invalid key change';end if;
 active:=p_ciphertext is not null;
 if (p_ciphertext is null) is distinct from (p_nonce is null) or
 (active and (length(p_ciphertext) not between 32 and 4096 or p_ciphertext !~ '^[A-Za-z0-9+/]+={0,2}$' or p_nonce !~ '^[A-Za-z0-9+/]+={0,2}$' or length(p_nonce) not between 16 and 64 or p_hint !~ '^[!-~]{4}$')) then raise exception 'invalid encrypted key';end if;
 perform pg_advisory_xact_lock(hashtext('wkys-provider-'||p_provider));
 select * into old from public.spry_ai_provider_keys where provider=p_provider for update;
 if found then
  if old.version<>p_expected then raise exception 'stale provider key version';end if;
  update public.spry_ai_provider_keys set ciphertext=p_ciphertext,nonce=p_nonce,hint=case when active then p_hint else '' end,version=version+1,updated_at=now(),updated_by=auth.uid() where provider=p_provider returning version into v;
 else
  if p_expected<>0 then raise exception 'stale provider key version';end if;
  insert into public.spry_ai_provider_keys(provider,ciphertext,nonce,hint,updated_by) values(p_provider,p_ciphertext,p_nonce,case when active then p_hint else '' end,auth.uid()) returning version into v;
 end if;
 insert into public.spry_ai_routing_audit(actor,action,target,version,detail,reason) values(auth.uid(),case when active then 'key_saved' else 'key_revoked' end,p_provider,v,jsonb_build_object('configured',active,'hint',case when active then p_hint else '' end),p_reason);
 return jsonb_build_object('provider',p_provider,'configured',active,'version',v);
end $$;
create function public.spry_ai_model_role_set(p_role text,p_provider text,p_model text,p_enabled boolean,p_input_rate bigint,p_output_rate bigint,p_expected bigint,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare old public.spry_ai_model_roles%rowtype;v bigint;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner MFA required';end if;
 if p_role not in ('blueprint_generation','independent_review','research_analysis') or p_provider not in ('openai','anthropic','gemini')
 or p_model !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{1,119}$' or p_enabled is null or p_input_rate not between 1 and 1000000
 or p_output_rate not between 1 and 1000000 or p_expected is null or p_expected<0
 or length(trim(coalesce(p_reason,'')))<12 or length(p_reason)>500 then raise exception 'invalid model role';end if;
 perform pg_advisory_xact_lock(hashtext('wkys-model-roles'));
 if p_enabled and not exists(select 1 from public.spry_ai_provider_keys where provider=p_provider and ciphertext is not null) then raise exception 'configure provider credential before enabling role';end if;
 if p_enabled and p_role in ('blueprint_generation','independent_review') and exists(
 select 1 from public.spry_ai_model_roles x where x.role<>p_role and x.role in ('blueprint_generation','independent_review') and x.enabled and x.provider=p_provider and x.model=p_model
 ) then raise exception 'independent reviewer must use a different model';end if;
 select * into old from public.spry_ai_model_roles where role=p_role for update;
 if found then
  if old.version<>p_expected then raise exception 'stale model assignment version';end if;
  update public.spry_ai_model_roles set provider=p_provider,model=p_model,enabled=p_enabled,input_rate=p_input_rate,output_rate=p_output_rate,updated_at=now(),updated_by=auth.uid(),version=version+1 where role=p_role returning version into v;
 else
  if p_expected<>0 then raise exception 'stale model assignment version';end if;
  insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate,updated_by) values(p_role,p_provider,p_model,p_enabled,p_input_rate,p_output_rate,auth.uid()) returning version into v;
 end if;
 insert into public.spry_ai_routing_audit(actor,action,target,version,detail,reason) values(auth.uid(),'role_assigned',p_role,v,jsonb_build_object('provider',p_provider,'model',p_model,'enabled',p_enabled,'input_rate',p_input_rate,'output_rate',p_output_rate,'previous_provider',old.provider,'previous_model',old.model,'previous_enabled',old.enabled),p_reason);
 return jsonb_build_object('role',p_role,'version',v,'provider',p_provider,'model',p_model,'enabled',p_enabled);
end $$;
-- Preserve existing reservation accounting and job/lease controls while adding
-- model-specific conservative rates and matching provider identity.
alter table public.spry_ai_reservations drop constraint if exists spry_ai_reservations_provider_check;
alter table public.spry_ai_reservations add constraint spry_ai_reservations_provider_check check(provider in ('openai','anthropic','gemini','brave','firecrawl'));
-- Optional research synthesis increases the per-attempt cap by ONE only.
alter table public.spry_automation_jobs drop constraint if exists spry_automation_jobs_attempt_ai_calls_check;
alter table public.spry_automation_jobs add constraint spry_automation_jobs_attempt_ai_calls_check check(attempt_ai_calls between 0 and 5);
alter table public.spry_automation_jobs drop constraint if exists spry_automation_jobs_ai_calls_check;
alter table public.spry_automation_jobs add constraint spry_automation_jobs_ai_calls_check check(ai_calls between 0 and 15);
create or replace function public.spry_reserve_assessment_provider(p_provider text,p_purpose text,p_model text,p_input bigint,p_output bigint,p_job uuid,p_lease uuid,p_client uuid,p_revision integer,p_actor uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;c public.spry_contacts%rowtype;a public.spry_assessments%rowtype;cfg public.spry_ai_budget%rowtype;cid uuid;rev integer;actor uuid;rid uuid;cost bigint;used bigint;life bigint;research_used bigint;ir bigint;orr bigint;is_model boolean;role_name text;role_cfg public.spry_ai_model_roles%rowtype;begin
 if p_provider is null or p_purpose is null or p_model is null or p_input is null or p_output is null then return null;end if;
 is_model:=p_provider in ('openai','anthropic','gemini');
 if p_job is not null then
  select * into j from public.spry_automation_jobs where id=p_job for update;
  if not found or j.kind<>'assessment_draft' or j.state<>'running' or not j.attempt_started or p_lease is null or j.lease_id is distinct from p_lease or j.lease_until<=clock_timestamp() or j.attempts not between 1 and 3 then return null;end if;
  select * into c from public.spry_contacts where id=j.contact_id for update;
  select * into a from public.spry_assessments where client_id=c.client_id for update;
  if not found or j.dedupe_key is distinct from 'draft-v2:'||c.client_id::text or a.revision is distinct from j.draft_revision or a.draft_status<>'running' or a.status not in ('submitted','review') then return null;end if;
  if is_model and (p_purpose not in ('generation','draft_review','repair','repair_review','research_analysis') or j.attempt_ai_calls>=5 or j.ai_calls>=15 or exists(select 1 from public.spry_ai_reservations r where r.assessment_job_id=j.id and r.assessment_attempt=j.attempts and r.purpose=p_purpose)) then return null;end if;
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

-- No untrusted browser table reads; authenticated callers only reach owner RPC.
revoke all on function public.spry_ai_provider_overview(),public.spry_ai_provider_key_set(text,text,text,text,bigint,text),public.spry_ai_model_role_set(text,text,text,boolean,bigint,bigint,bigint,text) from public,anon,authenticated;
grant execute on function public.spry_ai_provider_overview(),public.spry_ai_provider_key_set(text,text,text,text,bigint,text),public.spry_ai_model_role_set(text,text,text,boolean,bigint,bigint,bigint,text) to authenticated;
commit;
