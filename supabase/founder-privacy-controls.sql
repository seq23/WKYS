begin;
-- Her ask (7 Dec 2026): founder Privacy & Data Deletion controls.
-- 90-day auto-delete stays ON by default for every delivered Blueprint, while
-- manual retention_hold lets the founder save data on demand and open Stripe
-- disputes enforce an automatic Litigation Hold. Delivered Blueprints can be
-- deleted on customer request while preserving SHA-256, publication timestamp,
-- billing, contract and agreement receipts for legal & tax compliance.

alter table public.spry_clients
 add column if not exists retention_hold boolean not null default false,
 add column if not exists retention_hold_reason text,
 add column if not exists retention_hold_at timestamptz,
 add column if not exists retention_hold_by uuid references auth.users(id);

create table if not exists public.spry_privacy_deletion_events(
 id bigint generated always as identity primary key,
 client_id uuid not null references public.spry_clients(id) on delete cascade,
 action text not null check(action in ('purge_intake','delete_blueprint','hold_on','hold_off')),
 reason text,
 preserved_legal_receipt boolean not null default true,
 email_id text,
 actor uuid references auth.users(id),
 created_at timestamptz not null default now()
);
alter table public.spry_privacy_deletion_events enable row level security;
revoke all on public.spry_privacy_deletion_events from public,anon,authenticated,service_role;
grant select,insert,update on public.spry_privacy_deletion_events to service_role;

-- Allow controlled on-request Blueprint erasure through publication immutability
-- guards ONLY when invoked inside spry_delete_delivered_blueprint (which sets
-- transaction-local spry.privacy_erasure='on') and ONLY when report_sha256 and
-- published_at remain untouched.
create or replace function public.spry_guard_publication_binding() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and current_setting('spry.privacy_erasure',true)='on'
    and new.report='[Deleted at customer request]' and new.export_json is null
    and new.owner_notes is null and new.proposal=''
    and new.report_sha256 is not distinct from old.report_sha256
    and new.published_at is not distinct from old.published_at then
  return new;
 end if;
 if not exists(select 1 from public.spry_blueprint_current cur
 join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
 join public.spry_blueprint_approvals approval on (approval.client_id,approval.revision)=(r.client_id,r.revision)
 join public.spry_blueprint_policy_versions policy on policy.version=approval.policy_version
 join public.spry_assessment_reviews review on review.id=r.review_id
 join public.spry_publication_review_bindings binding on binding.review_id=review.id
 where cur.client_id=new.client_id and r.state='releasing'
 and approval.policy_version=(select max(version) from public.spry_blueprint_policy_versions)
 and approval.report_sha256=r.report_sha256 and approval.export_sha256=r.export_sha256
 and approval.proposal_sha256=r.proposal_sha256 and approval.review_id=r.review_id
 and approval.research_snapshot_id is not distinct from r.research_snapshot_id
 and approval.proposal_review_id is not distinct from r.proposal_review_id
 and not policy.global_pause and not exists(select 1 from public.spry_blueprint_holds h where h.client_id=cur.client_id)
 and r.report=new.report and r.report_sha256=new.report_sha256 and r.export_json=new.export_json
 and r.research_snapshot_id is not distinct from new.research_snapshot_id and r.review_id=new.review_id
 and review.client_id=new.client_id
 and (
  (review.verdict->>'verdict'='pass' and review.verdict->'findings'='[]'::jsonb)
  or (
   r.founder_override_at is not null
   and length(btrim(coalesce(r.founder_override_reason,'')))>=12
   and approval.mechanism='OWNER'
   and approval.actor is not null
  )
 )
 and review.report_sha256=r.report_sha256 and review.proposal_sha256=r.proposal_sha256
 and binding.export_json=r.export_json and binding.snapshot_id is not distinct from r.research_snapshot_id
 and (
  (r.founder_override_at is not null and length(btrim(coalesce(r.founder_override_reason,'')))>=12 and approval.mechanism='OWNER' and approval.actor is not null)
  or review.purpose<>'publication_review'
  or (r.proposal_review_id is not null and r.proposal_review_id<>r.review_id and
   exists(select 1 from public.spry_assessment_reviews proposal_review
    join public.spry_publication_review_bindings proposal_binding on proposal_binding.review_id=proposal_review.id
    where proposal_review.id=r.proposal_review_id and proposal_review.purpose='publication_review'
    and proposal_review.client_id=r.client_id and proposal_review.actor=approval.actor
    and proposal_review.verdict->>'verdict'='pass' and proposal_review.verdict->'findings'='[]'::jsonb
    and proposal_review.report_sha256=r.report_sha256 and proposal_review.proposal_sha256=r.proposal_sha256
    and proposal_binding.export_json=r.export_json and proposal_binding.snapshot_id is not distinct from r.research_snapshot_id))
 )
 and (review.purpose='publication_review' or (
    review.purpose in ('draft_review','repair_review') and r.proposal='' and new.proposal=''
    and review.actor is null and review.assessment_revision=r.assessment_revision
    and exists(select 1 from public.spry_ai_reservations reservation
     join public.spry_automation_jobs job on job.id=reservation.assessment_job_id
     join public.spry_assessment_research_snapshots source on source.id=r.research_snapshot_id
     where reservation.id=review.id and reservation.assessment_attempt=job.attempts
     and reservation.assessment_job_id=r.source_job and source.job_id=job.id
     and source.attempt=job.attempts and source.draft_revision=r.assessment_revision and source.client_id=r.client_id)
  ))) then raise exception 'P1.4A exact owner-approved publication required';end if;
 return new;
end $$;

create or replace function public.spry_p18_human_publication_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and current_setting('spry.privacy_erasure',true)='on'
    and new.report='[Deleted at customer request]' and new.export_json is null
    and new.owner_notes is null and new.proposal=''
    and new.report_sha256 is not distinct from old.report_sha256
    and new.published_at is not distinct from old.published_at then
  return new;
 end if;
 if not exists(
  select 1 from public.spry_blueprint_current cur
  join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
  join public.spry_blueprint_approvals ap on (ap.client_id,ap.revision)=(r.client_id,r.revision)
  join public.spry_blueprint_owners owner on owner.user_id=ap.actor
  join public.spry_founders founders on founders.user_id=ap.actor
  join public.spry_blueprint_policy_versions policy on policy.version=ap.policy_version
  where cur.client_id=new.client_id and r.state='releasing'
  and ap.actor is not null and ap.mechanism='OWNER'
  and policy.editorial_mode='MANUAL_ALL'
  and ap.policy_version=(select max(version) from public.spry_blueprint_policy_versions)
  and not policy.global_pause
  and r.report_sha256=new.report_sha256 and r.report=new.report
  and r.export_json=new.export_json and r.review_id=new.review_id
  and ap.report_sha256=r.report_sha256 and ap.export_sha256=r.export_sha256
  and ap.proposal_sha256=r.proposal_sha256 and ap.review_id=r.review_id
  and ap.proposal_review_id is not distinct from r.proposal_review_id
 ) then raise exception 'Authenticated human approval of the exact independently reviewed Blueprint is required';
 end if;
 return new;
end $$;

create or replace function public.spry_p18_owner_note_snapshot_immutable() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and current_setting('spry.privacy_erasure',true)='on'
    and new.report='[Deleted at customer request]' and new.export_json is null
    and new.owner_notes is null and new.proposal=''
    and new.report_sha256 is not distinct from old.report_sha256
    and new.published_at is not distinct from old.published_at then
  return new;
 end if;
 if new.owner_notes is distinct from old.owner_notes then
  raise exception 'Published owner note is immutable; create a controlled correction';
 end if;
 return new;
end $$;

create or replace function public.spry_p18_a_copy_owner_note() returns trigger
language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype;
begin
 if tg_op='UPDATE' and current_setting('spry.privacy_erasure',true)='on'
    and new.report='[Deleted at customer request]' and new.export_json is null
    and new.owner_notes is null and new.proposal=''
    and new.report_sha256 is not distinct from old.report_sha256
    and new.published_at is not distinct from old.published_at then
  return new;
 end if;
 select v.* into r from public.spry_blueprint_current c
 join public.spry_blueprint_revisions v on (v.client_id,v.revision)=(c.client_id,c.revision)
 where c.client_id=new.client_id and v.state='releasing';
 if not found or r.report_sha256<>new.report_sha256 then
  raise exception 'Owner note publication requires the exact releasing revision';end if;
 new.owner_notes=(select n.note from public.spry_blueprint_owner_notes n
  where n.client_id=new.client_id and n.revision=r.revision and n.report_sha256=r.report_sha256);
 return new;
end $$;

create or replace function public.spry_guard_diagnostic_privacy_hold() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and current_setting('spry.privacy_erasure',true)='on'
    and new.report='[Deleted at customer request]' and new.proposal=''
    and new.draft='' and new.ai_review='' and new.ai_consent_at is null then
  return new;
 end if;
 if exists(select 1 from public.spry_diagnostic_privacy_requests where client_id=new.client_id) then
  if new.ai_consent_at is not null then raise exception 'assessment privacy hold'; end if;
  if tg_op='UPDATE' then
   if new.report is distinct from old.report or new.proposal is distinct from old.proposal
      or (new.draft is distinct from old.draft and new.draft<>'')
      or (new.ai_review is distinct from old.ai_review and new.ai_review<>'')
   then raise exception 'assessment privacy hold'; end if;
  end if;
 end if;
 return new;
end $$;

-- Update spry_purge_intake: auto-delete at 90 days stays ON by default, while
-- manual retention_hold=true OR an open Stripe dispute skips the client ('waiting').
create or replace function public.spry_purge_intake(p_client uuid default null,p_dry_run boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ids uuid[]; checked integer; waiting integer:=0; revs integer; kept integer;
begin
 if p_dry_run is null then raise exception 'dry run flag required'; end if;
 if p_client is null then
  if not p_dry_run and exists(select 1 from public.spry_retention_runs where scope='scheduled' and not dry_run and ran_at>now()-interval '20 hours') then
   return jsonb_build_object('state','not_due');
  end if;
  with due as (
   select a.client_id,
    a.status<>'published'
    or cl.retention_hold
    or exists(select 1 from public.spry_contacts sc
      join public.spry_orders o on o.contact_id=sc.id
      join public.spry_financial_observations f on f.order_id=o.id
      where sc.client_id=a.client_id and f.dispute_state='open')
    or exists(select 1 from public.spry_automation_jobs j join public.spry_contacts c on c.id=j.contact_id
      where c.client_id=a.client_id and j.kind='assessment_draft' and j.state in ('queued','running'))
    or exists(select 1 from public.spry_blueprint_revisions r where r.client_id=a.client_id
      and r.state in ('needs_qa','ready_for_founder_review','held','approved','releasing')
      and r.revision>coalesce((select max(x.revision) from public.spry_blueprint_revisions x where x.client_id=a.client_id and x.state='published'),0)) as blocked
   from public.spry_assessments a
   join public.spry_clients cl on cl.id=a.client_id
   join public.spry_assessment_publications p on p.client_id=a.client_id
   where a.intake_purged_at is null and p.published_at<=now()-interval '90 days')
  select coalesce(array_agg(client_id) filter(where not blocked),'{}'),count(*) filter(where blocked) into ids,waiting from due;
  select count(*) into checked from public.spry_assessments a join public.spry_assessment_publications p on p.client_id=a.client_id where a.intake_purged_at is null;
 else
  if not exists(select 1 from public.spry_assessments where client_id=p_client) then raise exception 'unknown workspace'; end if;
  if exists(select 1 from public.spry_contacts sc
    join public.spry_orders o on o.contact_id=sc.id
    join public.spry_financial_observations f on f.order_id=o.id
    where sc.client_id=p_client and f.dispute_state='open') then
   raise exception 'Litigation Hold: cannot purge while a dispute is open';
  end if;
  if exists(select 1 from public.spry_clients where id=p_client and retention_hold) then
   raise exception 'Manual retention hold is active; release hold before purging';
  end if;
  if exists(select 1 from public.spry_automation_jobs j join public.spry_contacts c on c.id=j.contact_id
    where c.client_id=p_client and j.kind='assessment_draft' and j.state in ('queued','running')) then
   raise exception 'assessment job pending';
  end if;
  checked:=1; ids:=array[p_client];
 end if;
 select count(*) filter(where not referenced),count(*) filter(where referenced) into revs,kept from (
  select exists(select 1 from public.spry_blueprint_current x where x.client_id=r.client_id and x.revision=r.revision)
   or exists(select 1 from public.spry_blueprint_approvals x where x.client_id=r.client_id and x.revision=r.revision)
   or exists(select 1 from public.spry_blueprint_scope_attestations x where x.client_id=r.client_id and x.proposal_revision=r.revision)
   or exists(select 1 from public.spry_blueprint_owner_notes x where x.client_id=r.client_id and x.revision=r.revision) as referenced
  from public.spry_blueprint_revisions r where r.client_id=any(ids) and r.state<>'published') v;
 if not p_dry_run then
  update public.spry_assessments set answers='{}',draft='',ai_review='',draft_error='',ai_consent_at=null,intake_purged_at=now() where client_id=any(ids);
  update public.spry_diagnostic_imports set source_snapshot='{}' where client_id=any(ids);
  update public.spry_assessment_reviews set verdict='{}' where client_id=any(ids);
  delete from public.spry_blueprint_revisions r where r.client_id=any(ids) and r.state<>'published'
   and not exists(select 1 from public.spry_blueprint_current x where x.client_id=r.client_id and x.revision=r.revision)
   and not exists(select 1 from public.spry_blueprint_approvals x where x.client_id=r.client_id and x.revision=r.revision)
   and not exists(select 1 from public.spry_blueprint_scope_attestations x where x.client_id=r.client_id and x.proposal_revision=r.revision)
   and not exists(select 1 from public.spry_blueprint_owner_notes x where x.client_id=r.client_id and x.revision=r.revision);
 end if;
 insert into public.spry_retention_runs(scope,client_id,dry_run,checked,deleted,waiting,revisions_deleted,revisions_kept)
 values(case when p_client is null then 'scheduled' else 'request' end,p_client,p_dry_run,checked,cardinality(ids),waiting,revs,kept);
 return jsonb_build_object('state','done','dry_run',p_dry_run,'checked',checked,'deleted',cardinality(ids),'waiting',waiting,'revisions_deleted',revs,'revisions_kept',kept);
end $$;
revoke all on function public.spry_purge_intake(uuid,boolean) from public,anon,authenticated;
grant execute on function public.spry_purge_intake(uuid,boolean) to service_role;

-- On-request delivered Blueprint erasure (service_role only).
-- Erases deliverable text & structured export + purges intake & working copies,
-- while preserving report_sha256, published_at, orders, payments, agreements
-- and audit logs for legal & tax compliance. Refuses during an open dispute.
create or replace function public.spry_delete_delivered_blueprint(p_client uuid,p_reason text,p_actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 clean_reason text:=btrim(coalesce(p_reason,''));
 v_sha text;
 v_pub_at timestamptz;
 v_event_id bigint;
begin
 if p_client is null or not exists(select 1 from public.spry_clients where id=p_client) then
  raise exception 'unknown workspace';
 end if;
 if length(clean_reason)<8 or length(clean_reason)>500 or clean_reason ~ '[<>\u0000-\u001f]' then
  raise exception 'Deletion reason of 8-500 safe characters is required';
 end if;
 if exists(select 1 from public.spry_contacts sc
   join public.spry_orders o on o.contact_id=sc.id
   join public.spry_financial_observations f on f.order_id=o.id
   where sc.client_id=p_client and f.dispute_state='open') then
  raise exception 'Litigation Hold: cannot delete while a dispute is open';
 end if;
 select report_sha256,published_at into v_sha,v_pub_at
 from public.spry_assessment_publications where client_id=p_client;
 if not found then
  raise exception 'No delivered Blueprint to delete';
 end if;
 if exists(select 1 from public.spry_automation_jobs j join public.spry_contacts c on c.id=j.contact_id
   where c.client_id=p_client and j.kind='assessment_draft' and j.state in ('queued','running')) then
  raise exception 'assessment job pending';
 end if;

 perform set_config('spry.privacy_erasure','on',true);

 update public.spry_assessment_publications
 set report='[Deleted at customer request]',
     export_json=null,
     owner_notes=null,
     proposal=''
 where client_id=p_client;

 update public.spry_assessments
 set answers='{}',
     draft='',
     ai_review='',
     draft_error='',
     ai_consent_at=null,
     report='[Deleted at customer request]',
     proposal='',
     intake_purged_at=coalesce(intake_purged_at,now())
 where client_id=p_client;

 update public.spry_diagnostic_imports set source_snapshot='{}' where client_id=p_client;
 update public.spry_assessment_reviews set verdict='{}' where client_id=p_client;
 delete from public.spry_blueprint_revisions r where r.client_id=p_client and r.state<>'published'
  and not exists(select 1 from public.spry_blueprint_current x where x.client_id=r.client_id and x.revision=r.revision)
  and not exists(select 1 from public.spry_blueprint_approvals x where x.client_id=r.client_id and x.revision=r.revision)
  and not exists(select 1 from public.spry_blueprint_scope_attestations x where x.client_id=r.client_id and x.proposal_revision=r.revision)
  and not exists(select 1 from public.spry_blueprint_owner_notes x where x.client_id=r.client_id and x.revision=r.revision);

 update public.spry_clients
 set retention_hold=false,
     retention_hold_reason=null,
     retention_hold_at=null,
     retention_hold_by=null
 where id=p_client;

 insert into public.spry_privacy_deletion_events(client_id,action,reason,preserved_legal_receipt,actor)
 values(p_client,'delete_blueprint',clean_reason,true,p_actor)
 returning id into v_event_id;

 return jsonb_build_object(
  'deleted',true,
  'client_id',p_client,
  'event_id',v_event_id,
  'preserved_legal_receipt',true,
  'report_sha256',v_sha,
  'published_at',v_pub_at
 );
end $$;
revoke all on function public.spry_delete_delivered_blueprint(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.spry_delete_delivered_blueprint(uuid,text,uuid) to service_role;

commit;
