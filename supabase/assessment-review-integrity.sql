-- Additive review receipt guard. Apply while assessment workers are paused/drained.
begin;
do $$ begin
 if not coalesce((select paused from public.spry_automation_settings where id),false)
 or exists(select 1 from public.spry_automation_jobs where kind='assessment_draft' and state='running')
 then raise exception 'pause and drain assessment workers first'; end if;
end $$;
create function public.spry_validate_review_receipt() returns trigger
language plpgsql security invoker set search_path='' as $$
declare r public.spry_ai_reservations%rowtype; c public.spry_contacts%rowtype;
 a public.spry_assessments%rowtype; j public.spry_automation_jobs%rowtype;
begin
 select * into r from public.spry_ai_reservations where id=new.id;
 if not found or r.provider<>'openai' or r.receipt_state<>'received'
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
create trigger spry_validate_review_receipt before insert on public.spry_assessment_reviews
for each row execute function public.spry_validate_review_receipt();
revoke all on function public.spry_validate_review_receipt() from public,anon,authenticated;
grant execute on function public.spry_validate_review_receipt() to service_role;
commit;
