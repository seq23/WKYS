begin;
-- PD65/PD67 (her ruling 11 Dec 2026): intake answers and AI working copies are deleted 7 days after delivery, once the
-- free-revision window closes, replacing the 90-day timer of intake-retention.sql. Orders delivered before this
-- migration ran were told 90 days, so they keep that timer (PD72 ⭐8: nobody loses what they were told without notice).
-- Additive: one one-row policy table (the cutover is the moment this migration runs) and the same function, re-timed.
-- The 14-day file deletion (PD66) is NOT here: it needs the portal's deleted state and the existing-order notice first.
create table public.spry_retention_policy(
 id boolean primary key default true check(id),
 cutover_at timestamptz not null default now()
);
insert into public.spry_retention_policy(id) values(true);
alter table public.spry_retention_policy enable row level security;
revoke all on public.spry_retention_policy from public,anon,authenticated;

-- Unchanged from founder-privacy-controls.sql (holds, open disputes and in-flight revisions still wait) except the
-- due line: 7 days after delivery for orders delivered at or after the cutover, 90 days for orders delivered before it.
create or replace function public.spry_purge_intake(p_client uuid default null,p_dry_run boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ids uuid[]; checked integer; waiting integer:=0; revs integer; kept integer; cut timestamptz;
begin
 if p_dry_run is null then raise exception 'dry run flag required'; end if;
 if p_client is null then
  if not p_dry_run and exists(select 1 from public.spry_retention_runs where scope='scheduled' and not dry_run and ran_at>now()-interval '20 hours') then
   return jsonb_build_object('state','not_due');
  end if;
  select cutover_at into cut from public.spry_retention_policy where id;
  if cut is null then raise exception 'retention policy missing'; end if;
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
   where a.intake_purged_at is null
    and p.published_at<=now()-case when p.published_at>=cut then interval '7 days' else interval '90 days' end)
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
commit;
