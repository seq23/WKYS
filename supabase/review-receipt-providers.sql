-- Review receipt accepts every model provider the review record already accepts (additive, re-runnable; no table, row or grant changes).
-- Bug (found 4 Dec 2026, paid Blueprint e2e runs 13-15): Claude wrote, Gemini checked and passed, then the insert into
-- spry_assessment_reviews raised 'review receipt context mismatch': this trigger (assessment-review-integrity.sql) still
-- required provider 'openai', while spry_record_assessment_review (p1-4a-ai-cloudflare-fallback-and-budget.sql) and the
-- model roles already allow anthropic, gemini and cloudflare. Every non-OpenAI checker's verdict was refused.
-- Fix: the same function body with only the provider test widened to that list. Every other context check is unchanged.
begin;
create or replace function public.spry_validate_review_receipt() returns trigger
language plpgsql security invoker set search_path='' as $$
declare r public.spry_ai_reservations%rowtype; c public.spry_contacts%rowtype;
 a public.spry_assessments%rowtype; j public.spry_automation_jobs%rowtype;
begin
 select * into r from public.spry_ai_reservations where id=new.id;
 if not found or r.provider not in ('openai','anthropic','gemini','cloudflare') or r.receipt_state<>'received'
 or r.client_id is distinct from new.client_id
 or r.assessment_revision is distinct from new.assessment_revision
 or r.actor is distinct from new.actor or r.purpose is distinct from new.purpose
 or r.model is distinct from new.model then raise exception 'review receipt context mismatch'; end if;
 if new.purpose='publication_review' then
  select * into c from public.spry_contacts where client_id=new.client_id for update;
  select * into a from public.spry_assessments where client_id=new.client_id for update;
  if not found or c.id is null or c.stage='closed' or a.revision is distinct from new.assessment_revision
  or a.ai_consent_at is null or a.draft_status='running' or r.assessment_job_id is not null
  or not exists(select 1 from public.spry_founders where user_id=new.actor)
  or not exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid')
  then raise exception 'stale publication review'; end if;
 else
  select * into j from public.spry_automation_jobs where id=r.assessment_job_id for update;
  if not found or j.state<>'running' or j.attempts is distinct from r.assessment_attempt
  or j.draft_revision is distinct from new.assessment_revision or j.lease_until is null
  or j.lease_until<=clock_timestamp() or new.approved_proposal
  or new.proposal_sha256<>pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to('','UTF8')),'hex')
  then raise exception 'stale draft review'; end if;
 end if;
 return new;
end $$;
commit;
