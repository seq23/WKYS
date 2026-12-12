begin;
-- PD65 step 3 / PD66 / V24 (her ruling 11 Dec 2026): a delivered Blueprint's files are deleted 14 days after the
-- delivery of the latest version. A legal hold, an open card dispute, an assessment job still running or a revision
-- still in progress makes the order wait. What survives is the content-free record: hashes, dates, approvals,
-- accepted terms, orders and payments (PD68), plus one deletion-log row per order (PD144).
-- Orders first delivered before this migration ran keep the terms they bought under (counsel: no notice needed),
-- so the routine never touches them.
-- Additive: two columns, two tables, one guarded marker swap, one erasure (spry_private.erase_order_files) with two
-- callers (the daily public.spry_purge_files and the on-request public.spry_delete_delivered_blueprint), and the
-- files_deleted email. The immutability locks stay on for every other writer: they open only inside the erasure, for
-- the one order it is deleting, after that order's deletion-log row is written in the same transaction.

create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
alter table public.spry_schema_version enable row level security;
revoke all on public.spry_schema_version from public,anon,authenticated;

alter table public.spry_retention_policy add column if not exists files_cutover_at timestamptz;
update public.spry_retention_policy set files_cutover_at=now() where id and files_cutover_at is null;
alter table public.spry_retention_policy alter column files_cutover_at set default now(),alter column files_cutover_at set not null;
alter table public.spry_assessment_publications add column if not exists files_deleted_at timestamptz;

-- The deletion log: content-free, one row per order, read by the portal (date) and kept with the proof record.
create table if not exists public.spry_file_deletions(
 client_id uuid primary key references public.spry_clients(id) on delete cascade,
 first_delivered_at timestamptz not null,
 latest_delivered_at timestamptz not null,
 deleted_at timestamptz not null default now(),
 report_sha256 text,
 revisions_erased integer not null,
 history_erased integer not null,
 rows_deleted integer not null,
 requested boolean not null default false -- true: an early delete on the buyer's request; false: the 14-day window closed
);
create table if not exists public.spry_file_purge_runs(
 id bigint generated always as identity primary key,
 ran_at timestamptz not null default now(),
 dry_run boolean not null,
 checked integer not null, deleted integer not null, waiting integer not null, old_terms integer not null
);
alter table public.spry_file_deletions enable row level security;
alter table public.spry_file_purge_runs enable row level security;
revoke all on public.spry_file_deletions,public.spry_file_purge_runs from public,anon,authenticated;
grant select on public.spry_file_deletions,public.spry_file_purge_runs to service_role;

-- True only inside spry_purge_files for the order whose log row this same transaction wrote.
create or replace function spry_private.file_purge_open(p_client uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select current_setting('spry.file_purge',true)=p_client::text
  and exists(select 1 from public.spry_file_deletions d where d.client_id=p_client and d.deleted_at=now())
$$;
revoke all on function spry_private.file_purge_open(uuid) from public,anon,authenticated;

-- The publication and assessment guards already open for the on-request erasure marker; they now also open for the
-- scheduled marker. Each swap must hit exactly once or the migration stops.
do $$ declare f text; def text; n integer; begin
 foreach f in array array['spry_guard_publication_binding','spry_p18_human_publication_guard','spry_p18_owner_note_snapshot_immutable','spry_p18_a_copy_owner_note','spry_guard_diagnostic_privacy_hold'] loop
  def:=pg_get_functiondef(('public.'||f)::regproc);
  continue when position('[Deleted when the download window closed]' in def)>0;
  n:=(length(def)-length(replace(def,'new.report=''[Deleted at customer request]''','')))/length('new.report=''[Deleted at customer request]''');
  if n<>1 then raise exception 'marker swap: % has % markers, expected 1',f,n; end if;
  execute replace(def,'new.report=''[Deleted at customer request]''','new.report in (''[Deleted at customer request]'',''[Deleted when the download window closed]'')');
 end loop;
end $$;

-- Published versions stay immutable; the one allowed change is the purge's erasure of the content columns.
alter table public.spry_blueprint_revisions drop constraint spry_blueprint_revisions_report_check,
 add constraint spry_blueprint_revisions_report_check check(length(report) between 100 and 340000 or (report='' and export_json='{}'::jsonb));
create or replace function public.spry_blueprint_content_immutable() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if spry_private.file_purge_open(old.client_id) and new.report='' and new.export_json='{}'::jsonb and new.proposal='' and new.change_note=''
  and (new.client_id,new.revision,new.assessment_revision,new.source_job,new.report_sha256,new.export_sha256,new.research_snapshot_id,new.proposal_sha256,new.actor,new.created_at,new.state)
   is not distinct from (old.client_id,old.revision,old.assessment_revision,old.source_job,old.report_sha256,old.export_sha256,old.research_snapshot_id,old.proposal_sha256,old.actor,old.created_at,old.state) then
  return new;
 end if;
 if (new.client_id,new.revision,new.assessment_revision,new.source_job,new.report,new.report_sha256,new.export_json,
 new.export_sha256,new.research_snapshot_id,new.proposal,new.proposal_sha256,new.change_note,new.actor,new.created_at)
 is distinct from
 (old.client_id,old.revision,old.assessment_revision,old.source_job,old.report,old.report_sha256,old.export_json,
 old.export_sha256,old.research_snapshot_id,old.proposal,old.proposal_sha256,old.change_note,old.actor,old.created_at)
 or (old.state='published' and new.state<>'published') then
  raise exception 'Immutable Blueprint version content cannot be modified';
 end if;
 return new;
end $$;

-- Publication history and owner-note events stay append-only (no delete, ever); the purge may only blank their text.
create or replace function public.spry_blueprint_history_erasable() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 -- Each table's columns are only read inside its own branch (plpgsql resolves every field of an AND chain).
 if tg_op='UPDATE' and spry_private.file_purge_open(old.client_id) then
  if tg_table_name='spry_blueprint_publication_history' then
   if new.report='' and new.export_json='{}'::jsonb and new.proposal='' and new.owner_notes is null
    and (new.client_id,new.revision,new.report_sha256,new.review_id,new.research_snapshot_id,new.published_at,new.actor)
     is not distinct from (old.client_id,old.revision,old.report_sha256,old.review_id,old.research_snapshot_id,old.published_at,old.actor) then
    return new;
   end if;
  elsif tg_table_name='spry_blueprint_owner_note_events' then
   if new.note is null and (new.id,new.client_id,new.revision,new.actor,new.action,new.created_at)
     is not distinct from (old.id,old.client_id,old.revision,old.actor,old.action,old.created_at) then
    return new;
   end if;
  end if;
 end if;
 raise exception 'Published Blueprint history is append-only';
end $$;
create or replace trigger spry_blueprint_history_immutable before update or delete on public.spry_blueprint_publication_history
 for each row execute function public.spry_blueprint_history_erasable();
create or replace trigger spry_blueprint_owner_note_events_immutable before update or delete on public.spry_blueprint_owner_note_events
 for each row execute function public.spry_blueprint_history_erasable();

-- Once an order's files are deleted, nothing republishes content into it (PD66: no resend, no revision afterwards).
create or replace function public.spry_files_deleted_lock() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.files_deleted_at is not null and new is distinct from old then raise exception 'Files deleted: this order cannot be republished'; end if;
 return new;
end $$;
create or replace trigger spry_files_deleted_lock before update on public.spry_assessment_publications
 for each row execute function public.spry_files_deleted_lock();

-- What makes an order wait, for both deletion paths (the daily job and the early delete on request): a legal hold, an
-- open card dispute, an assessment job still running, or a revision still in progress. Null means nothing does.
create or replace function spry_private.file_deletion_blocked(p_client uuid) returns text
language sql stable security definer set search_path='' as $$
 select case
  when coalesce((select cl.retention_hold from public.spry_clients cl where cl.id=p_client),false) then 'legal hold'
  when exists(select 1 from public.spry_contacts sc join public.spry_orders o on o.contact_id=sc.id
    join public.spry_financial_observations f on f.order_id=o.id where sc.client_id=p_client and f.dispute_state='open') then 'open dispute'
  when exists(select 1 from public.spry_automation_jobs j join public.spry_contacts sc on sc.id=j.contact_id
    where sc.client_id=p_client and j.kind='assessment_draft' and j.state in ('queued','running')) then 'assessment job pending'
  when exists(select 1 from public.spry_blueprint_revisions r where r.client_id=p_client
    and r.state in ('needs_qa','ready_for_founder_review','held','approved','releasing')
    and r.revision>coalesce((select max(x.revision) from public.spry_blueprint_revisions x where x.client_id=p_client and x.state='published'),0)) then 'revision in progress'
 end
$$;
revoke all on function spry_private.file_deletion_blocked(uuid) from public,anon,authenticated;

-- The one erasure both paths run, so an early delete removes exactly what the 14-day job removes: every stored copy of
-- the Blueprint, its revisions and publication history text, owner notes, support requests, writer steps and working
-- copies. Kept: orders, payments, approvals, hashes (fingerprints), dates, accepted terms and the deletion log.
-- Callers check file_deletion_blocked first; this writes the log row that opens the locks for this order only.
create or replace function spry_private.erase_order_files(p_client uuid,p_requested boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_latest timestamptz; v_first timestamptz; v_sha text; revs integer; hist integer; rows_gone integer; k integer;
 tomb constant text:=case when p_requested then '[Deleted at customer request]' else '[Deleted when the download window closed]' end;
begin
 if p_client is null or p_requested is null then raise exception 'order and path required'; end if;
 select p.published_at,p.report_sha256 into v_latest,v_sha from public.spry_assessment_publications p
  where p.client_id=p_client and p.files_deleted_at is null for update;
 if not found then raise exception 'No delivered Blueprint to delete'; end if;
 select coalesce(min(h.published_at),v_latest) into v_first from public.spry_blueprint_publication_history h where h.client_id=p_client;
 insert into public.spry_file_deletions(client_id,first_delivered_at,latest_delivered_at,report_sha256,revisions_erased,history_erased,rows_deleted,requested)
 values(p_client,v_first,v_latest,v_sha,0,0,0,p_requested);
 perform set_config('spry.file_purge',p_client::text,true);
 perform set_config('spry.privacy_erasure','on',true);
 update public.spry_assessment_publications set report=tomb,export_json=null,owner_notes=null,proposal='',files_deleted_at=now() where client_id=p_client;
 update public.spry_assessments set answers='{}',draft='',ai_review='',draft_error='',ai_consent_at=null,report=tomb,proposal='',
  intake_purged_at=coalesce(intake_purged_at,now()) where client_id=p_client;
 perform set_config('spry.privacy_erasure','',true);
 update public.spry_blueprint_revisions set report='',export_json='{}',proposal='',change_note='' where client_id=p_client and report<>'';
 get diagnostics revs=row_count;
 update public.spry_blueprint_publication_history set report='',export_json='{}',proposal='',owner_notes=null where client_id=p_client and report<>'';
 get diagnostics hist=row_count;
 update public.spry_blueprint_owner_note_events set note=null where client_id=p_client and note is not null;
 delete from public.spry_blueprint_owner_notes where client_id=p_client; get diagnostics k=row_count; rows_gone:=k;
 delete from public.spry_portal_requests where client_id=p_client; get diagnostics k=row_count; rows_gone:=rows_gone+k;
 delete from public.spry_founder_flag_feedback where client_id=p_client; get diagnostics k=row_count; rows_gone:=rows_gone+k;
 delete from public.spry_blueprint_writer_steps w using public.spry_automation_jobs j,public.spry_contacts sc
  where w.job_id=j.id and j.contact_id=sc.id and sc.client_id=p_client; get diagnostics k=row_count; rows_gone:=rows_gone+k;
 update public.spry_assessment_research_snapshots set source_records='[]' where client_id=p_client;
 update public.spry_diagnostic_imports set source_snapshot='{}' where client_id=p_client;
 update public.spry_assessment_reviews set verdict='{}' where client_id=p_client;
 perform set_config('spry.file_purge','',true);
 update public.spry_file_deletions set revisions_erased=revs,history_erased=hist,rows_deleted=rows_gone where client_id=p_client;
 return jsonb_build_object('revisions_erased',revs,'history_erased',hist,'rows_deleted',rows_gone,'report_sha256',v_sha,'published_at',v_latest);
end $$;
revoke all on function spry_private.erase_order_files(uuid,boolean) from public,anon,authenticated;

-- The daily routine. Scheduled only (no per-order entry point), service_role only, at most one real run per 20 hours.
create or replace function public.spry_purge_files(p_dry_run boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cut timestamptz; c record; n_checked integer:=0; n_deleted integer:=0; n_waiting integer:=0; n_old integer:=0; left_over integer;
begin
 if p_dry_run is null then raise exception 'dry run flag required'; end if;
 if not p_dry_run and exists(select 1 from public.spry_file_purge_runs where not dry_run and ran_at>now()-interval '20 hours') then
  return jsonb_build_object('state','not_due');
 end if;
 select files_cutover_at into cut from public.spry_retention_policy where id;
 if cut is null then raise exception 'retention policy missing'; end if;
 for c in
  select p.client_id,p.published_at latest,
   coalesce((select min(h.published_at) from public.spry_blueprint_publication_history h where h.client_id=p.client_id),p.published_at) first,
   spry_private.file_deletion_blocked(p.client_id) is not null as blocked
  from public.spry_assessment_publications p
  where p.files_deleted_at is null
 loop
  n_checked:=n_checked+1;
  if c.first<cut then n_old:=n_old+1; continue; end if;
  if c.latest>now()-interval '14 days' then continue; end if;
  if c.blocked then n_waiting:=n_waiting+1; continue; end if;
  n_deleted:=n_deleted+1;
  if p_dry_run then continue; end if;
  perform spry_private.erase_order_files(c.client_id,false);
  insert into public.spry_privacy_deletion_events(client_id,action,reason,preserved_legal_receipt)
  values(c.client_id,'delete_blueprint','PD66: download window closed 14 days after the latest delivery',true);
 end loop;
 if not p_dry_run then
  -- Rule 0: an order past its window with nothing making it wait must not survive a real run.
  select count(*) into left_over from public.spry_assessment_publications p
   where p.files_deleted_at is null and p.published_at<=now()-interval '14 days'
   and coalesce((select min(h.published_at) from public.spry_blueprint_publication_history h where h.client_id=p.client_id),p.published_at)>=cut
   and p.client_id not in (select client_id from public.spry_file_deletions);
  if left_over>n_waiting then raise exception 'FILES_EXPIRED_REMAIN: % expired orders not deleted',left_over-n_waiting; end if;
 end if;
 insert into public.spry_file_purge_runs(dry_run,checked,deleted,waiting,old_terms) values(p_dry_run,n_checked,n_deleted,n_waiting,n_old);
 return jsonb_build_object('state','done','dry_run',p_dry_run,'checked',n_checked,'deleted',n_deleted,'waiting',n_waiting,'old_terms',n_old);
end $$;
revoke all on function public.spry_purge_files(boolean) from public,anon,authenticated;
grant execute on function public.spry_purge_files(boolean) to service_role;

-- The early delete on request (PD66): the same erasure as the 14-day job, and the same things make it wait. A legal
-- hold now refuses it (it used to clear the hold and delete); a revision in progress refuses it too. Asking again
-- after the files are gone returns the same receipt and changes nothing.
create or replace function public.spry_delete_delivered_blueprint(p_client uuid,p_reason text,p_actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare clean_reason text:=btrim(coalesce(p_reason,'')); v_sha text; v_pub_at timestamptz; v_deleted timestamptz; v_event_id bigint; why text;
begin
 if p_client is null or not exists(select 1 from public.spry_clients where id=p_client) then raise exception 'unknown workspace'; end if;
 if length(clean_reason)<8 or length(clean_reason)>500 or clean_reason ~ '[<>\u0000-\u001f]' then
  raise exception 'Deletion reason of 8-500 safe characters is required';
 end if;
 select report_sha256,published_at,files_deleted_at into v_sha,v_pub_at,v_deleted from public.spry_assessment_publications where client_id=p_client;
 if not found then raise exception 'No delivered Blueprint to delete'; end if;
 if v_deleted is not null then
  return jsonb_build_object('deleted',true,'already_deleted',true,'client_id',p_client,'files_deleted_at',v_deleted,
   'preserved_legal_receipt',true,'report_sha256',v_sha,'published_at',v_pub_at);
 end if;
 why:=spry_private.file_deletion_blocked(p_client);
 if why='open dispute' then raise exception 'Litigation Hold: cannot delete while a dispute is open'; end if;
 if why='legal hold' then raise exception 'Legal hold: release the hold before deleting this order'; end if;
 if why is not null then raise exception '%: delete after it finishes',why; end if;
 perform spry_private.erase_order_files(p_client,true);
 insert into public.spry_privacy_deletion_events(client_id,action,reason,preserved_legal_receipt,actor)
 values(p_client,'delete_blueprint',clean_reason,true,p_actor) returning id into v_event_id;
 return jsonb_build_object('deleted',true,'client_id',p_client,'event_id',v_event_id,'files_deleted_at',now(),
  'preserved_legal_receipt',true,'report_sha256',v_sha,'published_at',v_pub_at);
end $$;
revoke all on function public.spry_delete_delivered_blueprint(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.spry_delete_delivered_blueprint(uuid,text,uuid) to service_role;

-- The files_deleted email (PD66: the final "deleted" email always goes): one per order, to each paid buyer contact on
-- it, through the existing lifecycle sender (spry_lifecycle_jobs: one row per dedupe key, Resend idempotency on the
-- job id). The 14-day job queues it here; an early delete on request sends the same words as its confirmation
-- (server/privacy-controls.mjs), so each deletion sends one email. The words are built in code from the
-- same sentence the portal shows (server/files-deleted-email.mjs); this row only switches the kind on.
insert into public.spry_campaign_templates(kind,marketing,subject,body,enabled)
values('files_deleted',false,'Your Blueprint files have been deleted','Built by server/files-deleted-email.mjs from the deletion log.',true)
on conflict(kind) do nothing;
create or replace view public.spry_files_deleted_eligible with (security_invoker=true) as
select sc.id contact_id,'files_deleted'::text kind,sc.id::text||':files_deleted:'||d.client_id::text dedupe_key,d.deleted_at due_at
from public.spry_file_deletions d
join public.spry_contacts sc on sc.client_id=d.client_id
join public.spry_campaign_templates t on t.kind='files_deleted' and t.enabled and not t.marketing
cross join public.spry_launch_settings s
left join public.spry_marketing_preferences mp on mp.contact_id=sc.id
where s.id and not d.requested and d.deleted_at>=s.started_at and d.deleted_at<=now()
 and not sc.service_email_opt_out and mp.suppressed_at is null
 and exists(select 1 from public.spry_orders o where o.contact_id=sc.id and o.kind='assessment' and o.status='paid');
revoke all on public.spry_files_deleted_eligible from public,anon,authenticated;
grant select on public.spry_files_deleted_eligible to service_role;
do $$ declare prior text; begin
 prior:=regexp_replace(pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,true),';[[:space:]]*$','');
 if prior is null then raise exception 'Existing lifecycle eligibility view required'; end if;
 if position('spry_files_deleted_eligible' in prior)=0 then
  execute 'create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as select e.* from ('||prior||') e union all select * from public.spry_files_deleted_eligible';
 end if;
end $$;

insert into public.spry_schema_version(migration) values('file-deletion-v7') on conflict do nothing;
commit;
