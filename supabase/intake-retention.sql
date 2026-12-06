begin;
-- Her ask (6 Dec 2026): intake answers and AI working copies are deleted 90 days after a Blueprint is delivered,
-- or sooner when the customer asks. The delivered Blueprint, payment, contract and accounting rows are kept.
-- Additive: one column, one run log, one function; the privacy hold now lets erasure through.
alter table public.spry_assessments add column intake_purged_at timestamptz;

create table public.spry_retention_runs(
 id bigint generated always as identity primary key,
 scope text not null check(scope in ('scheduled','request')),
 client_id uuid references public.spry_clients(id) on delete set null,
 dry_run boolean not null,
 checked integer not null check(checked>=0),
 deleted integer not null check(deleted>=0),
 waiting integer not null check(waiting>=0),
 revisions_deleted integer not null check(revisions_deleted>=0),
 revisions_kept integer not null check(revisions_kept>=0),
 ran_at timestamptz not null default now()
);
alter table public.spry_retention_runs enable row level security;
revoke all on public.spry_retention_runs from public,anon,authenticated;

-- The privacy hold stops NEW AI output on a held workspace; blanking it (erasure) is always allowed.
create or replace function public.spry_guard_diagnostic_privacy_hold() returns trigger
language plpgsql security definer set search_path='' as $$
begin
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

-- p_client null: the scheduled sweep (real runs at most once per 20 hours). p_client set: one customer's request, now.
-- Erases: intake answers, imported diagnostic answers, the AI draft, AI review notes and verdicts, and unpublished
-- Blueprint versions nothing else points to. Clears AI consent so no model ever runs on the erased workspace again.
-- Keeps: published Blueprint versions and publication, orders, payments, agreements and audit rows.
create function public.spry_purge_intake(p_client uuid,p_dry_run boolean)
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
    or exists(select 1 from public.spry_automation_jobs j join public.spry_contacts c on c.id=j.contact_id
      where c.client_id=a.client_id and j.kind='assessment_draft' and j.state in ('queued','running'))
    or exists(select 1 from public.spry_blueprint_revisions r where r.client_id=a.client_id
      and r.state in ('needs_qa','ready_for_founder_review','held','approved','releasing')
      and r.revision>coalesce((select max(x.revision) from public.spry_blueprint_revisions x where x.client_id=a.client_id and x.state='published'),0)) as blocked
   from public.spry_assessments a join public.spry_assessment_publications p on p.client_id=a.client_id
   where a.intake_purged_at is null and p.published_at<=now()-interval '90 days')
  select coalesce(array_agg(client_id) filter(where not blocked),'{}'),count(*) filter(where blocked) into ids,waiting from due;
  select count(*) into checked from public.spry_assessments a join public.spry_assessment_publications p on p.client_id=a.client_id where a.intake_purged_at is null;
 else
  if not exists(select 1 from public.spry_assessments where client_id=p_client) then raise exception 'unknown workspace'; end if;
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

-- Operator lookup by customer email (scripts/intake-retention.mjs --email <address>). Refuses unknown or ambiguous emails.
create function public.spry_retention_client(p_email text)
returns uuid language plpgsql security definer set search_path='' as $$
declare ids uuid[];
begin
 select array_agg(distinct client_id) into ids from public.spry_contacts where lower(email)=lower(trim(p_email)) and client_id is not null;
 if ids is null or cardinality(ids)=0 then raise exception 'unknown email'; end if;
 if cardinality(ids)>1 then raise exception 'multiple workspaces for email'; end if;
 return ids[1];
end $$;
revoke all on function public.spry_retention_client(text) from public,anon,authenticated;
grant execute on function public.spry_retention_client(text) to service_role;
commit;
