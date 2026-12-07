-- Founder Review Cockpit: scheduled push, MFA-logged petty-flag override + root-fix log,
-- 20,000-char optional founder memo, and live 24h refund / 72h delivery / 7d revision clocks.
-- Additive and re-runnable. Apply after blueprint-save-flagged-drafts.sql.
begin;

-- 1. Additive columns on spry_blueprint_revisions
alter table public.spry_blueprint_revisions
 add column if not exists scheduled_release_at timestamptz,
 add column if not exists founder_override_reason text not null default '',
 add column if not exists founder_override_at timestamptz;

-- Extend spry_blueprint_revisions.state check constraint to include 'scheduled'
do $$ declare con text; begin
 for con in
  select conname from pg_constraint
  where conrelid='public.spry_blueprint_revisions'::regclass
   and contype='c'
   and pg_get_constraintdef(oid) like '%ready_for_founder_review%'
 loop
  execute format('alter table public.spry_blueprint_revisions drop constraint %I', con);
 end loop;
end $$;
alter table public.spry_blueprint_revisions
 add constraint spry_blueprint_revisions_state_check
 check (state in ('needs_qa','ready_for_founder_review','held','rejected','approved','scheduled','releasing','published'));

-- Extend spry_blueprint_editorial_events.action check constraint for cockpit actions
do $$ declare con text; begin
 for con in
  select conname from pg_constraint
  where conrelid='public.spry_blueprint_editorial_events'::regclass
   and contype='c'
   and pg_get_constraintdef(oid) like '%correction_start%'
 loop
  execute format('alter table public.spry_blueprint_editorial_events drop constraint %I', con);
 end loop;
end $$;
alter table public.spry_blueprint_editorial_events
 add constraint spry_blueprint_editorial_events_action_check
 check (action in ('hold','reject','resume','approve','release','correction_start','schedule','cancel_schedule','override_flag','scheduled_release','scheduled_hold'));

-- Lift spry_blueprint_owner_notes.note limit from 2,000 to 20,000 characters
do $$ declare con text; begin
 for con in
  select conname from pg_constraint
  where conrelid='public.spry_blueprint_owner_notes'::regclass
   and contype='c'
   and pg_get_constraintdef(oid) like '%length(note)%'
 loop
  execute format('alter table public.spry_blueprint_owner_notes drop constraint %I', con);
 end loop;
end $$;
alter table public.spry_blueprint_owner_notes
 add constraint spry_blueprint_owner_notes_note_check
 check (length(note) between 1 and 20000);

-- 2. Private root-fix log for recurring petty Gemini QA flags (service_role + owner RPC only)
create table if not exists public.spry_founder_flag_feedback(
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references public.spry_clients(id) on delete cascade,
 revision integer not null,
 buyer_family text not null default '',
 findings jsonb not null default '[]'::jsonb,
 reason text not null,
 created_at timestamptz not null default now()
);
alter table public.spry_founder_flag_feedback enable row level security;
revoke all on table public.spry_founder_flag_feedback from public,anon,authenticated;

-- 3. Update spry_blueprint_note_save to allow up to 20,000 chars and cancel pending schedule on edit
create or replace function public.spry_blueprint_note_save(p_client uuid,p_revision integer,p_note text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype; clean_note text:=nullif(btrim(coalesce(p_note,'')),'');
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'MFA founder authorization required';end if;
 if length(coalesce(p_note,''))>20000 or replace(replace(coalesce(p_note,''),E'\n',''),E'\t','') ~ '[[:cntrl:]]' then
  raise exception 'Owner note must be optional plain text, up to 20000 characters';end if;
 perform pg_advisory_xact_lock(124914,11);
 select v.* into r from public.spry_blueprint_current c
 join public.spry_blueprint_revisions v on (v.client_id,v.revision)=(c.client_id,c.revision)
 where c.client_id=p_client for update of c;
 if not found or r.revision<>p_revision or r.state in ('published','releasing','rejected') then
  raise exception 'Owner note cannot modify a stale or published Blueprint';end if;
 if clean_note is null then
  delete from public.spry_blueprint_owner_notes where client_id=p_client and revision=p_revision;
 else
  insert into public.spry_blueprint_owner_notes(client_id,revision,report_sha256,note,actor)
  values(p_client,p_revision,r.report_sha256,clean_note,auth.uid())
  on conflict(client_id,revision) do update set note=excluded.note,actor=excluded.actor,
   updated_at=now(),report_sha256=excluded.report_sha256;
 end if;
 delete from public.spry_blueprint_approvals where client_id=p_client and revision=p_revision;
 if r.state in ('approved','scheduled') then
  update public.spry_blueprint_revisions set state='ready_for_founder_review',scheduled_release_at=null
  where client_id=p_client and revision=p_revision;
 end if;
 insert into public.spry_blueprint_owner_note_events(client_id,revision,actor,action,note)
 values(p_client,p_revision,auth.uid(),case when clean_note is null then 'clear' else 'save' end,clean_note);
 return jsonb_build_object('saved',true,'has_note',clean_note is not null,'approval_invalidated',r.state in ('approved','scheduled'));
end $$;

-- 4. Update spry_blueprint_hold so holding/rejecting a scheduled revision clears scheduled_release_at
create or replace function public.spry_blueprint_hold(p_client uuid,p_revision integer,p_action text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision)
 where b.client_id=p_client for update of b;
 if not found or r.revision<>p_revision or r.state in ('published','releasing') then raise exception 'stale candidate';end if;
 if p_action in ('hold','reject') then
  if length(trim(coalesce(p_reason,''))) not between 8 and 500 then raise exception 'reason required';end if;
  insert into public.spry_blueprint_holds(client_id,reason,actor) values(p_client,p_reason,auth.uid()) on conflict(client_id) do update set reason=excluded.reason,actor=excluded.actor,updated_at=now();
  update public.spry_blueprint_revisions set state=case when p_action='reject' then 'rejected' else 'held' end,scheduled_release_at=null where client_id=p_client and revision=p_revision;
 elsif p_action='resume' then
  delete from public.spry_blueprint_holds where client_id=p_client;
  update public.spry_blueprint_revisions set state=case when review_id is not null then 'ready_for_founder_review' else 'needs_qa' end,scheduled_release_at=null where client_id=p_client and revision=p_revision;
 else raise exception 'invalid hold action';end if;
 delete from public.spry_blueprint_approvals where client_id=p_client and revision=p_revision;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,report_sha256)
 values(p_client,p_revision,p_action,auth.uid(),coalesce(p_reason,''),r.report_sha256);
 return true;
end $$;

-- 5. MFA-logged Founder Override for petty Gemini flags
create or replace function public.spry_blueprint_override_flag(
 p_client uuid,
 p_revision integer,
 p_report_sha256 text,
 p_reason text,
 p_log_root_fix boolean default true
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.spry_blueprint_revisions%rowtype;
 a public.spry_assessments%rowtype;
 p public.spry_blueprint_policy_versions%rowtype;
 fail_review_id uuid;
 fail_findings jsonb:='[]'::jsonb;
 clean_reason text:=btrim(coalesce(p_reason,''));
begin
 perform pg_advisory_xact_lock(124914,11);
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 if length(clean_reason) not between 12 and 500 then raise exception 'override reason of 12 to 500 characters required';end if;
 select r0.* into r from public.spry_blueprint_current b
 join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision)
 where b.client_id=p_client for update of b;
 if not found or r.revision is distinct from p_revision or r.report_sha256 is distinct from p_report_sha256 or r.state<>'needs_qa' then
  raise exception 'exact needs_qa revision required for flag override';
 end if;
 select * into a from public.spry_assessments where client_id=p_client;
 select * into p from public.spry_blueprint_policy_versions order by version desc limit 1;
 -- Bind the exact failed review receipt (same client, report_sha256, export_json, research_snapshot_id)
 select q.id,coalesce(q.verdict->'findings','[]'::jsonb) into fail_review_id,fail_findings
 from public.spry_assessment_reviews q
 join public.spry_publication_review_bindings b on b.review_id=q.id
 where q.client_id=r.client_id and q.report_sha256=r.report_sha256
  and b.export_json=r.export_json and b.snapshot_id is not distinct from r.research_snapshot_id
 order by q.created_at desc limit 1;
 if r.review_id is null and fail_review_id is null then
  raise exception 'bound independent review record required before override';
 end if;
 update public.spry_blueprint_revisions
 set review_id=coalesce(r.review_id,fail_review_id),
  founder_override_reason=clean_reason,
  founder_override_at=now(),
  state='ready_for_founder_review'
 where client_id=p_client and revision=p_revision;
 if coalesce(p_log_root_fix,true) then
  insert into public.spry_founder_flag_feedback(client_id,revision,buyer_family,findings,reason)
  values(p_client,p_revision,coalesce(a.answers->>'buyer_family',''),coalesce(fail_findings,'[]'::jsonb),clean_reason);
 end if;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,policy_version,report_sha256)
 values(p_client,p_revision,'override_flag',auth.uid(),clean_reason,p.version,r.report_sha256);
 return jsonb_build_object('overridden',true,'client_id',p_client,'revision',p_revision,'state','ready_for_founder_review','logged_root_fix',coalesce(p_log_root_fix,true));
end $$;

-- 6. Update spry_blueprint_approve to accept MFA-overridden revisions alongside passing QA
create or replace function public.spry_blueprint_approve(p_client uuid,p_revision integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype;p public.spry_blueprint_policy_versions%rowtype;is_override boolean:=false;begin
 perform pg_advisory_xact_lock(124914,11);
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision)
 where b.client_id=p_client for update of b;
 select * into p from public.spry_blueprint_policy_versions order by version desc limit 1;
 if not found or r.revision is distinct from p_revision or r.state<>'ready_for_founder_review' or p.global_pause
 or exists(select 1 from public.spry_blueprint_holds where client_id=p_client) then raise exception 'review is held, stale or policy paused';end if;
 is_override:=(r.founder_override_at is not null and length(btrim(coalesce(r.founder_override_reason,'')))>=12);
 if r.review_id is null or not exists(select 1 from public.spry_assessment_reviews v join public.spry_publication_review_bindings b on b.review_id=v.id
 where v.id=r.review_id and v.client_id=p_client
 and ((v.verdict->>'verdict'='pass' and v.verdict->'findings'='[]'::jsonb) or is_override)
 and v.report_sha256=r.report_sha256 and v.proposal_sha256=r.proposal_sha256 and b.export_json=r.export_json and b.snapshot_id is not distinct from r.research_snapshot_id)
 then raise exception 'exact independent QA is required';end if;
 if not is_override and exists(select 1 from public.spry_assessment_reviews q where q.id=r.review_id and q.purpose='publication_review')
 and (r.proposal_review_id is null or r.proposal_review_id=r.review_id or
 not exists(select 1 from public.spry_assessment_reviews q join public.spry_publication_review_bindings x on x.review_id=q.id
  where q.id=r.proposal_review_id and q.purpose='publication_review' and q.client_id=p_client
  and q.actor=auth.uid() and q.assessment_revision=r.assessment_revision+1
  and q.verdict->>'verdict'='pass' and q.verdict->'findings'='[]'::jsonb
  and q.report_sha256=r.report_sha256 and q.proposal_sha256=r.proposal_sha256
  and x.export_json=r.export_json and x.snapshot_id is not distinct from r.research_snapshot_id))
 then raise exception 'separate independent proposal QA missing';end if;
 insert into public.spry_blueprint_approvals(client_id,revision,actor,report_sha256,export_sha256,proposal_sha256,research_snapshot_id,review_id,proposal_review_id,policy_version)
 values(p_client,p_revision,auth.uid(),r.report_sha256,r.export_sha256,r.proposal_sha256,r.research_snapshot_id,r.review_id,r.proposal_review_id,p.version)
 on conflict do nothing;
 update public.spry_blueprint_revisions set state='approved',scheduled_release_at=null where client_id=p_client and revision=p_revision;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,policy_version,report_sha256)
 values(p_client,p_revision,'approve',auth.uid(),case when is_override then 'Exact founder-overridden publication approved: '||r.founder_override_reason else 'Exact independently reviewed publication approved' end,p.version,r.report_sha256);
 return true;
end $$;

-- 7. Update spry_guard_publication_binding() so automated paths strictly require verdict='pass',
-- while owner-approved exact revisions with MFA founder_override_at + >=12-char reason are allowed.
create or replace function public.spry_guard_publication_binding() returns trigger language plpgsql security invoker set search_path='' as $$
begin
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

-- 8. Update spry_blueprint_release so it can also push 'scheduled' revisions immediately and handle overridden revisions
create or replace function public.spry_blueprint_release(p_client uuid,p_revision integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype;p public.spry_blueprint_policy_versions%rowtype;a public.spry_assessments%rowtype;v public.spry_assessment_reviews%rowtype;c public.spry_contacts%rowtype;is_override boolean:=false;begin
 perform pg_advisory_xact_lock(124914,11);
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision)
 where b.client_id=p_client for update of b;
 select * into p from public.spry_blueprint_policy_versions order by version desc limit 1;
 select * into a from public.spry_assessments where client_id=p_client for update;
 select * into c from public.spry_contacts where client_id=p_client for update;
 select * into v from public.spry_assessment_reviews where id=r.review_id;
 if r.revision is distinct from p_revision or r.state not in ('approved','scheduled') or p.global_pause or c.stage='closed'
 or a.revision<>r.assessment_revision+1 or (a.status='published' and r.revision<=1)
 or (a.status<>'published' and exists(select 1 from public.spry_assessment_publications where client_id=p_client))
 or exists(select 1 from public.spry_blueprint_holds where client_id=p_client)
 or not exists(select 1 from public.spry_clients where id=p_client and service_tier<>'suspended')
 or not exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid')
 or exists(select 1 from public.spry_orders where contact_id=c.id and kind='implementation' and status in ('pending','paid'))
 or not exists(select 1 from public.spry_blueprint_approvals x where x.client_id=p_client and x.revision=r.revision
 and x.report_sha256=r.report_sha256 and x.export_sha256=r.export_sha256 and x.proposal_sha256=r.proposal_sha256
 and x.policy_version=p.version and x.review_id=r.review_id and x.proposal_review_id is not distinct from r.proposal_review_id) then raise exception 'release preconditions not met';end if;
 is_override:=(r.founder_override_at is not null and length(btrim(coalesce(r.founder_override_reason,'')))>=12 and v.verdict->>'verdict' is distinct from 'pass');
 if not is_override and v.purpose='publication_review' and v.approved_proposal and (pg_catalog.btrim(r.proposal)='' or r.proposal_review_id is null
 or not exists(select 1 from public.spry_assessment_reviews q where q.id=r.proposal_review_id and q.approved_proposal)) then
  raise exception 'issued proposal requires approved proposal review';end if;
 update public.spry_blueprint_revisions set state='releasing',scheduled_release_at=null where client_id=p_client and revision=p_revision;
 if not is_override and a.status='published' then
  if v.purpose<>'publication_review' or not exists(select 1 from public.spry_blueprint_publication_history where client_id=p_client) then
   raise exception 'correction requires fresh independent publication review and preserved history';end if;
  perform public.spry_publish_assessment_v2(p_client,a.revision,r.report,r.proposal,v.approved_proposal,auth.uid(),r.review_id,r.research_snapshot_id,r.export_json);
 elsif not is_override and v.purpose='publication_review' then
  perform public.spry_publish_assessment_v2(p_client,a.revision,r.report,r.proposal,v.approved_proposal,auth.uid(),r.review_id,r.research_snapshot_id,r.export_json);
 else
  if not is_override and (v.purpose not in ('draft_review','repair_review') or r.proposal<>'') then raise exception 'unsupported review receipt';end if;
  update public.spry_assessments set draft=r.report,report=r.report,proposal='',proposal_approved=false,status='published',revision=revision+1,updated_at=now() where client_id=p_client;
  insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,research_snapshot_id,review_id)
  values(p_client,r.report,'',r.report_sha256,r.export_json,r.research_snapshot_id,r.review_id)
  on conflict(client_id) do update set report=excluded.report,proposal=excluded.proposal,report_sha256=excluded.report_sha256,export_json=excluded.export_json,research_snapshot_id=excluded.research_snapshot_id,review_id=excluded.review_id,published_at=now();
  update public.spry_contacts set stage='blueprint_delivered',updated_at=now() where id=c.id;
  insert into public.spry_funnel_audit(actor,action,target) values(auth.uid(),'report_publish',p_client);
 end if;
 insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,research_snapshot_id,published_at,actor)
 select p_client,p_revision,r.report,r.report_sha256,r.export_json,x.proposal,r.review_id,r.research_snapshot_id,x.published_at,auth.uid()
 from public.spry_assessment_publications x where x.client_id=p_client on conflict(client_id,revision) do nothing;
 update public.spry_blueprint_revisions set state='published',scheduled_release_at=null where client_id=p_client and revision=p_revision;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,policy_version,report_sha256)
 values(p_client,p_revision,'release',auth.uid(),'Published approved exact Blueprint revision',p.version,r.report_sha256);
 return true;
end $$;

-- 9. Scheduled release RPCs
create or replace function public.spry_blueprint_schedule_release(
 p_client uuid,
 p_revision integer,
 p_report_sha256 text,
 p_release_at timestamptz,
 p_reason text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.spry_blueprint_revisions%rowtype;
 p public.spry_blueprint_policy_versions%rowtype;
 clean_reason text:=btrim(coalesce(p_reason,''));
begin
 perform pg_advisory_xact_lock(124914,11);
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 if p_release_at is null or p_release_at < clock_timestamp()-interval '1 minute' or p_release_at > clock_timestamp()+interval '30 days' then
  raise exception 'scheduled release time must be within the next 30 days';
 end if;
 if length(clean_reason) > 500 then raise exception 'schedule reason too long';end if;
 select r0.* into r from public.spry_blueprint_current b
 join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision)
 where b.client_id=p_client for update of b;
 select * into p from public.spry_blueprint_policy_versions order by version desc limit 1;
 if not found or r.revision is distinct from p_revision or r.report_sha256 is distinct from p_report_sha256
 or r.state not in ('ready_for_founder_review','approved','scheduled')
 or p.global_pause or exists(select 1 from public.spry_blueprint_holds where client_id=p_client) then
  raise exception 'exact eligible revision required to schedule release';
 end if;
 if r.state='ready_for_founder_review' then
  perform public.spry_blueprint_approve(p_client,p_revision);
 elsif not exists(
  select 1 from public.spry_blueprint_approvals x
  where x.client_id=p_client and x.revision=r.revision and x.report_sha256=r.report_sha256
   and x.export_sha256=r.export_sha256 and x.proposal_sha256=r.proposal_sha256
   and x.policy_version=p.version and x.review_id=r.review_id
   and x.proposal_review_id is not distinct from r.proposal_review_id
 ) then
  raise exception 'approval record out of date; re-approve before scheduling';
 end if;
 update public.spry_blueprint_revisions
 set state='scheduled',scheduled_release_at=p_release_at
 where client_id=p_client and revision=p_revision;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,policy_version,report_sha256)
 values(p_client,p_revision,'schedule',auth.uid(),case when clean_reason<>'' then clean_reason else 'Scheduled release for '||to_char(p_release_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') end,p.version,r.report_sha256);
 return jsonb_build_object('scheduled',true,'client_id',p_client,'revision',p_revision,'state','scheduled','scheduled_release_at',p_release_at);
end $$;

create or replace function public.spry_blueprint_cancel_schedule(
 p_client uuid,
 p_revision integer,
 p_reason text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.spry_blueprint_revisions%rowtype;
 p public.spry_blueprint_policy_versions%rowtype;
 clean_reason text:=btrim(coalesce(p_reason,''));
begin
 perform pg_advisory_xact_lock(124914,11);
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 if length(clean_reason) > 500 then raise exception 'cancel reason too long';end if;
 select r0.* into r from public.spry_blueprint_current b
 join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision)
 where b.client_id=p_client for update of b;
 if not found or r.revision is distinct from p_revision or r.state<>'scheduled' then
  raise exception 'only a scheduled revision may be canceled';
 end if;
 select * into p from public.spry_blueprint_policy_versions order by version desc limit 1;
 delete from public.spry_blueprint_approvals where client_id=p_client and revision=p_revision;
 update public.spry_blueprint_revisions
 set state='ready_for_founder_review',scheduled_release_at=null
 where client_id=p_client and revision=p_revision;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,policy_version,report_sha256)
 values(p_client,p_revision,'cancel_schedule',auth.uid(),case when clean_reason<>'' then clean_reason else 'Founder canceled scheduled release' end,p.version,r.report_sha256);
 return jsonb_build_object('canceled',true,'client_id',p_client,'revision',p_revision,'state','ready_for_founder_review');
end $$;

-- Service-role cron worker: release due scheduled Blueprints atomically, refusing refunded/suspended orders
create or replace function public.spry_blueprint_release_due()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.spry_blueprint_revisions%rowtype;
 p public.spry_blueprint_policy_versions%rowtype;
 a public.spry_assessments%rowtype;
 c public.spry_contacts%rowtype;
 ap public.spry_blueprint_approvals%rowtype;
 v public.spry_assessment_reviews%rowtype;
 is_override boolean;
 paid_ok boolean;
 active_client boolean;
 hold_actor uuid;
 released_count integer:=0;
 held_count integer:=0;
 skipped_count integer:=0;
begin
 perform pg_advisory_xact_lock(124914,11);
 select * into p from public.spry_blueprint_policy_versions order by version desc limit 1;
 if not found or p.global_pause then
  return jsonb_build_object('released',0,'held',0,'skipped',0,'paused',true);
 end if;
 for r in
  select r0.*
  from public.spry_blueprint_current b
  join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision)
  where r0.state='scheduled' and r0.scheduled_release_at is not null and r0.scheduled_release_at <= clock_timestamp()
  order by r0.scheduled_release_at asc
  for update of r0 skip locked
 loop
  select * into a from public.spry_assessments where client_id=r.client_id for update;
  select * into c from public.spry_contacts where client_id=r.client_id for update;
  select * into ap from public.spry_blueprint_approvals where client_id=r.client_id and revision=r.revision;
  select * into v from public.spry_assessment_reviews where id=r.review_id;

  paid_ok:=c.id is not null and c.stage<>'closed'
   and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid');
  active_client:=exists(select 1 from public.spry_clients w where w.id=r.client_id and w.service_tier<>'suspended');

  if not paid_ok or not active_client then
   hold_actor:=coalesce(ap.actor,r.actor,(select user_id from public.spry_blueprint_owners limit 1));
   if hold_actor is not null then
    insert into public.spry_blueprint_holds(client_id,reason,actor)
    values(r.client_id,'ORDER_NOT_PAID_OR_SUSPENDED',hold_actor)
    on conflict(client_id) do update set reason='ORDER_NOT_PAID_OR_SUSPENDED',actor=excluded.actor,updated_at=now();
    insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,policy_version,report_sha256)
    values(r.client_id,r.revision,'scheduled_hold',hold_actor,'ORDER_NOT_PAID_OR_SUSPENDED',p.version,r.report_sha256);
   end if;
   delete from public.spry_blueprint_approvals where client_id=r.client_id and revision=r.revision;
   update public.spry_blueprint_revisions set state='held',scheduled_release_at=null where client_id=r.client_id and revision=r.revision;
   insert into public.spry_funnel_audit(actor,action,target) values(hold_actor,'scheduled_hold',r.client_id);
   held_count:=held_count+1;
   continue;
  end if;

  if ap.client_id is null or ap.actor is null or ap.mechanism<>'OWNER'
  or ap.policy_version<>p.version
  or ap.report_sha256<>r.report_sha256 or ap.export_sha256<>r.export_sha256
  or ap.proposal_sha256<>r.proposal_sha256 or ap.review_id<>r.review_id
  or ap.proposal_review_id is distinct from r.proposal_review_id
  or a.revision<>r.assessment_revision+1 or (a.status='published' and r.revision<=1)
  or (a.status<>'published' and exists(select 1 from public.spry_assessment_publications where client_id=r.client_id))
  or exists(select 1 from public.spry_blueprint_holds where client_id=r.client_id)
  or exists(select 1 from public.spry_orders where contact_id=c.id and kind='implementation' and status in ('pending','paid')) then
   skipped_count:=skipped_count+1;
   continue;
  end if;

  is_override:=(r.founder_override_at is not null and length(btrim(coalesce(r.founder_override_reason,'')))>=12 and v.verdict->>'verdict' is distinct from 'pass');
  if not is_override and v.purpose='publication_review' and v.approved_proposal and (pg_catalog.btrim(r.proposal)='' or r.proposal_review_id is null
  or not exists(select 1 from public.spry_assessment_reviews q where q.id=r.proposal_review_id and q.approved_proposal)) then
   skipped_count:=skipped_count+1;
   continue;
  end if;

  update public.spry_blueprint_revisions set state='releasing',scheduled_release_at=null where client_id=r.client_id and revision=r.revision;
  if not is_override and a.status='published' then
   if v.purpose<>'publication_review' or not exists(select 1 from public.spry_blueprint_publication_history where client_id=r.client_id) then
    raise exception 'correction requires fresh independent publication review and preserved history';end if;
   perform public.spry_publish_assessment_v2(r.client_id,a.revision,r.report,r.proposal,v.approved_proposal,ap.actor,r.review_id,r.research_snapshot_id,r.export_json);
  elsif not is_override and v.purpose='publication_review' then
   perform public.spry_publish_assessment_v2(r.client_id,a.revision,r.report,r.proposal,v.approved_proposal,ap.actor,r.review_id,r.research_snapshot_id,r.export_json);
  else
   if not is_override and (v.purpose not in ('draft_review','repair_review') or r.proposal<>'') then
    raise exception 'unsupported review receipt';end if;
   update public.spry_assessments set draft=r.report,report=r.report,proposal='',proposal_approved=false,status='published',revision=revision+1,updated_at=now() where client_id=r.client_id;
   insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,research_snapshot_id,review_id)
   values(r.client_id,r.report,'',r.report_sha256,r.export_json,r.research_snapshot_id,r.review_id)
   on conflict(client_id) do update set report=excluded.report,proposal=excluded.proposal,report_sha256=excluded.report_sha256,export_json=excluded.export_json,research_snapshot_id=excluded.research_snapshot_id,review_id=excluded.review_id,published_at=now();
   update public.spry_contacts set stage='blueprint_delivered',updated_at=now() where id=c.id;
   insert into public.spry_funnel_audit(actor,action,target) values(ap.actor,'report_publish',r.client_id);
  end if;

  insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,research_snapshot_id,published_at,actor)
  select r.client_id,r.revision,r.report,r.report_sha256,r.export_json,x.proposal,r.review_id,r.research_snapshot_id,x.published_at,ap.actor
  from public.spry_assessment_publications x where x.client_id=r.client_id on conflict(client_id,revision) do nothing;
  update public.spry_blueprint_revisions set state='published',scheduled_release_at=null where client_id=r.client_id and revision=r.revision;
  insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,policy_version,report_sha256)
  values(r.client_id,r.revision,'scheduled_release',ap.actor,'Published scheduled approved Blueprint revision',p.version,r.report_sha256);
  released_count:=released_count+1;
 end loop;
 return jsonb_build_object('released',released_count,'held',held_count,'skipped',skipped_count);
end $$;

-- 10. Root-fix log reader (latest 50 logged petty flags)
create or replace function public.spry_blueprint_root_fix_log()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select coalesce(jsonb_agg(row_to_json(t)::jsonb),'[]'::jsonb) into v from (
  select f.id,f.client_id,c.name as client_name,f.revision,f.buyer_family,f.findings,f.reason,f.created_at
  from public.spry_founder_flag_feedback f
  left join public.spry_clients c on c.id=f.client_id
  order by f.created_at desc
  limit 50
 ) t;
 return coalesce(v,'[]'::jsonb);
end $$;

-- 11. Expose scheduled_release_at, submitted_at, paid_at, published_at, founder_override_reason, buyer_family
-- in spry_blueprint_queue() and spry_blueprint_get(p_client)
create or replace function public.spry_blueprint_queue() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select coalesce(jsonb_agg(jsonb_build_object('client_id',r.client_id,'revision',r.revision,'state',r.state,
 'created_at',r.created_at,'scheduled_release_at',r.scheduled_release_at,
 'submitted_at',coalesce(a.ai_consent_at,(select min(j.created_at) from public.spry_automation_jobs j where j.dedupe_key='draft-v2:'||a.client_id::text),a.updated_at),
 'paid_at',(select max(o.paid_at) from public.spry_contacts sc join public.spry_orders o on o.contact_id=sc.id where sc.client_id=r.client_id and o.kind='assessment' and o.status='paid'),
 'published_at',(select pub.published_at from public.spry_assessment_publications pub where pub.client_id=r.client_id),
 'founder_override_reason',r.founder_override_reason,'founder_override_at',r.founder_override_at,
 'scope',a.answers->>'automation_scope','buyer',a.answers->>'buyer_family','buyer_family',a.answers->>'buyer_family',
 'name',c.name,'report_sha256',r.report_sha256,'review_id',r.review_id,'proposal_review_id',r.proposal_review_id,
 'qa_status',case when r.founder_override_at is not null then 'OVERRIDDEN' when r.review_id is null then 'NEEDS_QA' else 'PASS_RECEIPT' end,
 'qa_findings',coalesce(
  (select q.verdict->'findings' from public.spry_assessment_reviews q where q.id=r.review_id),
  (select q.verdict->'findings' from public.spry_assessment_reviews q where q.client_id=r.client_id and q.report_sha256=r.report_sha256 order by q.created_at desc limit 1),
  '[]'::jsonb),
 'has_hold',h.client_id is not null,
 'has_approval',exists(select 1 from public.spry_blueprint_approvals approval where approval.client_id=r.client_id and approval.revision=r.revision),
 'cost_category_count',(select count(distinct k.category) from public.spry_blueprint_cost_items k where k.client_id=r.client_id and k.proposal_revision=r.revision),
 'scope_attested',exists(select 1 from public.spry_blueprint_scope_attestations att where att.client_id=r.client_id and att.proposal_revision=r.revision),
 'commercial_route','OPEN_PRIVATE_REVISION_FOR_SCREEN',
 'delivery_state',(select j.state from public.spry_contacts contact join public.spry_lifecycle_jobs j
  on j.dedupe_key=contact.id::text||':blueprint_ready:'||case when r.revision=1 then 'once' else 'revision-'||r.revision::text end
  where contact.client_id=r.client_id order by j.updated_at desc limit 1),
 'exception_code',(select e.code from public.spry_assessment_exceptions e where e.client_id=r.client_id and e.state='open' order by e.created_at desc limit 1))
 order by r.created_at desc),'[]'::jsonb) into v
 from public.spry_blueprint_current b join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(b.client_id,b.revision)
 join public.spry_assessments a on a.client_id=r.client_id join public.spry_clients c on c.id=r.client_id
 left join public.spry_blueprint_holds h on h.client_id=r.client_id;
 return coalesce(v,'[]'::jsonb);
end $$;

create or replace function public.spry_blueprint_get(p_client uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select jsonb_build_object('client_id',r.client_id,'client_name',c.name,'revision',r.revision,'assessment_revision',r.assessment_revision,
 'report',r.report,'export_json',r.export_json,'research_snapshot_id',r.research_snapshot_id,
 'review_id',r.review_id,'proposal_review_id',r.proposal_review_id,'proposal',r.proposal,'state',r.state,'change_note',r.change_note,
 'scheduled_release_at',r.scheduled_release_at,
 'submitted_at',coalesce(a.ai_consent_at,(select min(j.created_at) from public.spry_automation_jobs j where j.dedupe_key='draft-v2:'||a.client_id::text),a.updated_at),
 'paid_at',(select max(o.paid_at) from public.spry_contacts sc join public.spry_orders o on o.contact_id=sc.id where sc.client_id=r.client_id and o.kind='assessment' and o.status='paid'),
 'published_at',(select pub.published_at from public.spry_assessment_publications pub where pub.client_id=r.client_id),
 'founder_override_reason',r.founder_override_reason,'founder_override_at',r.founder_override_at,
 'buyer_family',a.answers->>'buyer_family',
 'ai_review',a.ai_review,
 'qa_findings',coalesce(
  (select q.verdict->'findings' from public.spry_assessment_reviews q where q.id=r.review_id),
  (select q.verdict->'findings' from public.spry_assessment_reviews q where q.client_id=r.client_id and q.report_sha256=r.report_sha256 order by q.created_at desc limit 1),
  '[]'::jsonb),
 'history',(select coalesce(jsonb_agg(jsonb_build_object('revision',h.revision,'state',h.state,'actor',h.actor,'created_at',h.created_at,'change_note',h.change_note,'report_sha256',h.report_sha256) order by h.revision desc),'[]'::jsonb)
 from public.spry_blueprint_revisions h where h.client_id=r.client_id),
 'intake',a.answers,'held_reason',(select x.reason from public.spry_blueprint_holds x where x.client_id=r.client_id),
 'approved',exists(select 1 from public.spry_blueprint_approvals x where x.client_id=r.client_id and x.revision=r.revision),
 'paid_blueprint',exists(select 1 from public.spry_contacts sc join public.spry_orders o on o.contact_id=sc.id where sc.client_id=r.client_id and o.kind='assessment' and o.status='paid'),
 'scope_attestation',(select to_jsonb(sa) from public.spry_blueprint_scope_attestations sa where sa.client_id=r.client_id and sa.proposal_revision=r.revision),
 'editorial_events',(select coalesce(jsonb_agg(jsonb_build_object('revision',ev.revision,'action',ev.action,'actor',ev.actor,'reason',ev.reason,'policy_version',ev.policy_version,'report_sha256',ev.report_sha256,'created_at',ev.created_at) order by ev.id desc),'[]'::jsonb) from public.spry_blueprint_editorial_events ev where ev.client_id=r.client_id)) into v
 from public.spry_blueprint_current b join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(b.client_id,b.revision)
 join public.spry_assessments a on a.client_id=r.client_id join public.spry_clients c on c.id=r.client_id where b.client_id=p_client;
 return v;
end $$;

-- 12. Grants
revoke all on function
 public.spry_blueprint_schedule_release(uuid,integer,text,timestamptz,text),
 public.spry_blueprint_cancel_schedule(uuid,integer,text),
 public.spry_blueprint_override_flag(uuid,integer,text,text,boolean),
 public.spry_blueprint_root_fix_log(),
 public.spry_blueprint_note_save(uuid,integer,text),
 public.spry_blueprint_hold(uuid,integer,text,text),
 public.spry_blueprint_approve(uuid,integer),
 public.spry_blueprint_release(uuid,integer),
 public.spry_blueprint_queue(),
 public.spry_blueprint_get(uuid)
from public,anon,authenticated;

grant execute on function
 public.spry_blueprint_schedule_release(uuid,integer,text,timestamptz,text),
 public.spry_blueprint_cancel_schedule(uuid,integer,text),
 public.spry_blueprint_override_flag(uuid,integer,text,text,boolean),
 public.spry_blueprint_root_fix_log(),
 public.spry_blueprint_note_save(uuid,integer,text),
 public.spry_blueprint_hold(uuid,integer,text,text),
 public.spry_blueprint_approve(uuid,integer),
 public.spry_blueprint_release(uuid,integer),
 public.spry_blueprint_queue(),
 public.spry_blueprint_get(uuid)
to authenticated;

revoke all on function public.spry_blueprint_release_due() from public,anon,authenticated;
grant execute on function public.spry_blueprint_release_due() to service_role;

commit;
