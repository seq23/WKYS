-- Auto-revision: a customer's revision request becomes an AI-drafted correction waiting for the founder (Option A),
-- with a switch (Option B, OFF by default) that sends a clean draft by itself. Her ask 20 Dec 2026: "start, i choose
-- option A, but i want option B built in with a switch i can turn on when im ready".
-- ADDITIVE ONLY and re-runnable: three new tables, service functions, two owner functions, and three narrow patches
-- of the human-approval guards. Nothing is dropped, no row of an existing table changes.
--
-- Who can do what:
--   * The scheduled job (service role) claims a batch, saves ONE private correction draft, records the two independent
--     QA reviews and, only when the switch is on and every check is clean, releases it. It never touches the customer's
--     published version until a release (which only the switch can open).
--   * The switch is changed by spry_autorev_set_policy, which needs the founder's signed-in session (the same gate as
--     every other owner action), an expected version and a reason of at least 8 characters, and logs every change.
--   * Red-list findings (a failed QA verdict) NEVER release, switch on or off: spry_autorev_bind refuses a draft whose
--     reviews are not a clean pass, and spry_autorev_release also needs flags_clear (nothing that holds it, decided in server/auto-revision.mjs) to be true.
--
-- The three guards below stay the rule for everyone else. spry_autorev_release_open(client) is true ONLY inside the
-- transaction of spry_autorev_release, for a job in state 'releasing', while the switch is on and the draft is clean.
begin;

create table if not exists public.spry_autorev_policy(
 id boolean primary key default true check(id),
 auto_send boolean not null default false,
 version bigint not null default 1,
 updated_by uuid references auth.users(id),
 updated_at timestamptz not null default now()
);
insert into public.spry_autorev_policy(id,auto_send) values(true,false) on conflict do nothing;

create table if not exists public.spry_autorev_policy_log(
 id bigserial primary key,
 version bigint not null,
 auto_send boolean not null,
 actor uuid not null references auth.users(id),
 reason text not null check(length(reason) between 8 and 500),
 created_at timestamptz not null default now()
);

create table if not exists public.spry_autorev_jobs(
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references public.spry_clients(id) on delete cascade,
 state text not null default 'drafting' check(state in ('drafting','ready','failed','sent','held','releasing')),
 request_ids uuid[] not null check(cardinality(request_ids) between 1 and 500),
 covered_until timestamptz not null,
 base_revision integer not null,
 draft_revision integer,
 saved boolean not null default false,
 window_label text not null check(window_label in ('inside','outside')),
 instructions text,
 changes jsonb,
 qa jsonb,
 review_id uuid,
 proposal_review_id uuid,
 flags_clear boolean not null default false,
 failure text,
 lease_until timestamptz not null,
 announced_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index if not exists spry_autorev_one_drafting on public.spry_autorev_jobs(client_id) where state='drafting';
create index if not exists spry_autorev_jobs_client on public.spry_autorev_jobs(client_id,created_at desc);
create index if not exists spry_autorev_jobs_announce on public.spry_autorev_jobs(updated_at) where announced_at is null;

alter table public.spry_autorev_policy enable row level security;
alter table public.spry_autorev_policy_log enable row level security;
alter table public.spry_autorev_jobs enable row level security;
revoke all on public.spry_autorev_policy,public.spry_autorev_policy_log,public.spry_autorev_jobs from public,anon,authenticated;
revoke all on sequence public.spry_autorev_policy_log_id_seq from public,anon,authenticated;
grant select on public.spry_autorev_policy,public.spry_autorev_policy_log,public.spry_autorev_jobs to service_role;

-- The founder who acts for the job: a founder who is also an enrolled owner. No founder = the job fails loudly.
create or replace function spry_private.autorev_actor() returns uuid language sql stable security definer set search_path='' as $$
 select f.user_id from public.spry_founders f join public.spry_blueprint_owners o on o.user_id=f.user_id order by f.user_id limit 1
$$;
revoke all on function spry_private.autorev_actor() from public,anon,authenticated;

-- True only while spry_autorev_release is publishing this client's draft: job 'releasing', switch on, draft clean,
-- and the draft is the client's current revision. Every other caller gets false, so the human guards stay shut.
create or replace function public.spry_autorev_release_open(p_client uuid,p_revision integer default null)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.spry_autorev_jobs j
  join public.spry_autorev_policy p on p.id
  join public.spry_blueprint_current cur on cur.client_id=j.client_id and cur.revision=j.draft_revision
  where j.client_id=p_client and j.state='releasing' and p.auto_send and j.flags_clear
  and (p_revision is null or j.draft_revision=p_revision))
$$;
revoke all on function public.spry_autorev_release_open(uuid,integer) from public,anon,authenticated;
grant execute on function public.spry_autorev_release_open(uuid,integer) to service_role;

-- One job as the server and the email need it. Internal: no caller outside the functions below.
create or replace function spry_private.autorev_job_json(p_job uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('job_id',j.id,'client_id',j.client_id,'state',j.state,'window_label',j.window_label,
  'base_revision',j.base_revision,'draft_revision',j.draft_revision,'instructions',j.instructions,'changes',j.changes,'qa',j.qa,
  'flags_clear',j.flags_clear,'failure',j.failure,'created_at',j.created_at,
  'delivered_at',public.spry_order_windows(j.client_id)->>'delivered_at','revision_until',public.spry_order_windows(j.client_id)->>'revision_until',
  'customer',public.spry_revision_customer(j.client_id),
  'requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'created_at',r.created_at,'message',r.message) order by r.created_at)
    from public.spry_portal_requests r where r.id=any(j.request_ids)),'[]'::jsonb))
 from public.spry_autorev_jobs j where j.id=p_job
$$;
revoke all on function spry_private.autorev_job_json(uuid) from public,anon,authenticated;

-- Claim ONE batch: every request since the latest delivery that no earlier job covered. Later requests get the next job.
-- A client whose current revision is not the published one (a draft waits for the founder, or a hold) is left alone.
create or replace function public.spry_autorev_claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare c uuid;w jsonb;cut timestamptz;ids uuid[];mx timestamptz;j uuid;cur public.spry_blueprint_revisions%rowtype;lbl text;
begin
 perform pg_advisory_xact_lock(124914,12);
 update public.spry_autorev_jobs set state='failed',failure='The draft did not finish in time.',updated_at=now() where state='drafting' and lease_until<now();
 for c in select r.client_id from public.spry_portal_requests r where r.subject='Free revision request' group by r.client_id order by min(r.created_at) loop
  w:=public.spry_order_windows(c);
  if w is null or w->>'delivered_at' is null then continue;end if;
  if exists(select 1 from public.spry_autorev_jobs where client_id=c and state in ('drafting','releasing'))
   or exists(select 1 from public.spry_blueprint_holds where client_id=c)
   or not exists(select 1 from public.spry_clients where id=c and service_tier<>'suspended')
   or not exists(select 1 from public.spry_orders o join public.spry_contacts ct on ct.id=o.contact_id where ct.client_id=c and o.kind='assessment' and o.status in ('paid','comped'))
  then continue;end if;
  select r0.* into cur from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision) where b.client_id=c;
  if not found or cur.state<>'published' then continue;end if;
  select coalesce(max(covered_until),'-infinity'::timestamptz) into cut from public.spry_autorev_jobs where client_id=c;
  select array_agg(r.id order by r.created_at),max(r.created_at) into ids,mx from public.spry_portal_requests r
   where r.client_id=c and r.subject='Free revision request' and r.created_at>=(w->>'delivered_at')::timestamptz and r.created_at>cut;
  if ids is null then continue;end if;
  lbl:=case when coalesce((w->>'revision_used')::boolean,false) is not true and mx<=(w->>'revision_until')::timestamptz then 'inside' else 'outside' end;
  insert into public.spry_autorev_jobs(client_id,request_ids,covered_until,base_revision,window_label,lease_until)
  values(c,ids,mx,cur.revision,lbl,now()+interval '25 minutes') returning id into j;
  return spry_private.autorev_job_json(j);
 end loop;
 return null;
end $$;
revoke all on function public.spry_autorev_claim() from public,anon,authenticated;
grant execute on function public.spry_autorev_claim() to service_role;

-- What the writer reads: the current Blueprint, the intake, and the founder who acts for the job.
create or replace function public.spry_autorev_get(p_job uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare j public.spry_autorev_jobs%rowtype;r public.spry_blueprint_revisions%rowtype;a public.spry_assessments%rowtype;f uuid;
begin
 select * into j from public.spry_autorev_jobs where id=p_job and state='drafting';
 if not found then raise exception 'job is not drafting';end if;
 f:=spry_private.autorev_actor();
 if f is null then raise exception 'no enrolled founder';end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision) where b.client_id=j.client_id;
 select * into a from public.spry_assessments where client_id=j.client_id;
 if r.revision is distinct from j.base_revision or r.state<>'published' then raise exception 'job baseline is stale';end if;
 return jsonb_build_object('client_id',j.client_id,'revision',r.revision,'assessment_revision',r.assessment_revision,'report',r.report,
  'export_json',r.export_json,'proposal',r.proposal,'research_snapshot_id',r.research_snapshot_id,'intake',coalesce(a.answers,'{}'::jsonb),'actor',f);
end $$;
revoke all on function public.spry_autorev_get(uuid) from public,anon,authenticated;
grant execute on function public.spry_autorev_get(uuid) to service_role;

-- The saved private draft, in the shape the review and the digest read (the owner function spry_blueprint_get needs a signed-in session).
create or replace function public.spry_autorev_draft(p_job uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare j public.spry_autorev_jobs%rowtype;r public.spry_blueprint_revisions%rowtype;a public.spry_assessments%rowtype;
begin
 select * into j from public.spry_autorev_jobs where id=p_job and state='drafting' and draft_revision is not null;
 if not found then raise exception 'job has no draft in progress';end if;
 select * into r from public.spry_blueprint_revisions where client_id=j.client_id and revision=j.draft_revision;
 select * into a from public.spry_assessments where client_id=j.client_id;
 if r.revision is null or r.state<>'needs_qa' then raise exception 'draft is not waiting for review';end if;
 return jsonb_build_object('client_id',r.client_id,'revision',r.revision,'assessment_revision',r.assessment_revision,'state',r.state,
  'report',r.report,'export_json',r.export_json,'proposal',r.proposal,'research_snapshot_id',r.research_snapshot_id,'change_note',r.change_note,
  'intake',coalesce(a.answers,'{}'::jsonb),
  'submitted_at',coalesce(a.ai_consent_at,a.updated_at));
end $$;
revoke all on function public.spry_autorev_draft(uuid) from public,anon,authenticated;
grant execute on function public.spry_autorev_draft(uuid) to service_role;

-- What the writer was told and what it changed (shown to the founder before and after).
create or replace function public.spry_autorev_record(p_job uuid,p_instructions text,p_changes jsonb) returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.spry_autorev_jobs set instructions=left(coalesce(p_instructions,''),20000),changes=p_changes,updated_at=now() where id=p_job and state='drafting';
 return found;
end $$;
revoke all on function public.spry_autorev_record(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.spry_autorev_record(uuid,text,jsonb) to service_role;

-- Step 1 of the private correction draft: the same as spry_blueprint_start_correction, with the founder as the acting user.
-- The metered writer calls (editorial_regeneration) are only allowed while the current revision is a private draft, so this
-- copy of the published version is made BEFORE the writer runs, exactly as the manual route does. The published customer
-- version is never touched.
create or replace function public.spry_autorev_start(p_job uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare j public.spry_autorev_jobs%rowtype;prior public.spry_blueprint_revisions%rowtype;pub public.spry_assessment_publications%rowtype;
 a public.spry_assessments%rowtype;f uuid;n integer;
begin
 perform pg_advisory_xact_lock(124914,11);
 select * into j from public.spry_autorev_jobs where id=p_job for update;
 if not found or j.state<>'drafting' or j.draft_revision is not null then raise exception 'job cannot start a draft';end if;
 f:=spry_private.autorev_actor();
 if f is null then raise exception 'no enrolled founder';end if;
 select r.* into prior from public.spry_blueprint_current cur join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
  where cur.client_id=j.client_id for update of cur;
 select * into pub from public.spry_assessment_publications where client_id=j.client_id for update;
 select * into a from public.spry_assessments where client_id=j.client_id for update;
 if not found or pub.client_id is null or prior.revision is distinct from j.base_revision or prior.state<>'published' or a.status<>'published'
  or pub.report_sha256 is distinct from prior.report_sha256 or pub.report is distinct from prior.report
  or exists(select 1 from public.spry_blueprint_holds where client_id=j.client_id) then raise exception 'correction baseline stale or unverified';end if;
 insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,research_snapshot_id,published_at,actor)
 values(j.client_id,prior.revision,pub.report,pub.report_sha256,pub.export_json,pub.proposal,pub.review_id,pub.research_snapshot_id,pub.published_at,f) on conflict do nothing;
 if not exists(select 1 from public.spry_blueprint_publication_history where client_id=j.client_id and revision=prior.revision and report_sha256=pub.report_sha256)
 then raise exception 'publication archive conflict';end if;
 n:=prior.revision+1;
 insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,source_job,report,report_sha256,export_json,export_sha256,research_snapshot_id,review_id,proposal,proposal_sha256,state,change_note,actor)
 values(j.client_id,n,a.revision-1,null,prior.report,prior.report_sha256,prior.export_json,prior.export_sha256,prior.research_snapshot_id,null,prior.proposal,prior.proposal_sha256,'needs_qa','AI-drafted client revision, not yet approved',null);
 update public.spry_blueprint_current set revision=n,updated_at=now() where client_id=j.client_id;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,report_sha256)
 values(j.client_id,n,'correction_start',f,'AI-drafted correction, not yet approved: client revision requested',prior.report_sha256);
 update public.spry_autorev_jobs set draft_revision=n,updated_at=now() where id=p_job;
 return n;
end $$;
revoke all on function public.spry_autorev_start(uuid) from public,anon,authenticated;
grant execute on function public.spry_autorev_start(uuid) to service_role;

-- Step 2: save the writer's revision as the next private revision (spry_blueprint_save_revision, founder acting). Once per job.
create or replace function public.spry_autorev_save(p_job uuid,p_report text,p_export jsonb,p_proposal text,p_note text) returns integer
language plpgsql security definer set search_path='' as $$
declare j public.spry_autorev_jobs%rowtype;old public.spry_blueprint_revisions%rowtype;f uuid;n integer;h text;note text:=btrim(coalesce(p_note,''));
begin
 perform pg_advisory_xact_lock(124914,11);
 select * into j from public.spry_autorev_jobs where id=p_job for update;
 if not found or j.state<>'drafting' or j.draft_revision is null or j.saved then raise exception 'job cannot save a draft';end if;
 f:=spry_private.autorev_actor();
 if f is null then raise exception 'no enrolled founder';end if;
 select r.* into old from public.spry_blueprint_current cur join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
  where cur.client_id=j.client_id for update of cur;
 if old.revision is distinct from j.draft_revision or old.state<>'needs_qa' or exists(select 1 from public.spry_blueprint_holds where client_id=j.client_id)
  then raise exception 'draft changed under the job';end if;
 if p_report is null or length(p_report) not between 100 and 610000 or p_export is null or octet_length(p_export::text)>1000000
  or p_proposal is null or length(p_proposal)>20000 or length(note) not between 8 and 500 then raise exception 'invalid editorial revision';end if;
 h:=encode(sha256(convert_to(p_report,'UTF8')),'hex');
 if p_export->>'report_sha256' is distinct from h or jsonb_typeof(p_export->'sections')<>'object'
  or p_export->'evidence' is distinct from old.export_json->'evidence'
  or p_export->'financial_inputs' is distinct from old.export_json->'financial_inputs'
  or p_export->'financial_model' is distinct from old.export_json->'financial_model' then raise exception 'revision violates verified evidence and server finances';end if;
 n:=old.revision+1;
 insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,source_job,report,report_sha256,export_json,export_sha256,research_snapshot_id,review_id,proposal,proposal_sha256,state,change_note,actor)
 values(j.client_id,n,old.assessment_revision,old.source_job,p_report,h,p_export,encode(sha256(convert_to(p_export::text,'UTF8')),'hex'),old.research_snapshot_id,null,p_proposal,encode(sha256(convert_to(p_proposal,'UTF8')),'hex'),'needs_qa',note,null);
 update public.spry_blueprint_current set revision=n,updated_at=now() where client_id=j.client_id;
 update public.spry_autorev_jobs set draft_revision=n,saved=true,updated_at=now() where id=p_job;
 return n;
end $$;
revoke all on function public.spry_autorev_save(uuid,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.spry_autorev_save(uuid,text,jsonb,text,text) to service_role;

-- Bind two distinct, clean, independent QA reviews to the draft (the rule of spry_blueprint_bind_review) and mark the job
-- ready. A review that is not a clean pass can never be bound, so a red-list draft stays in needs_qa for the founder.
create or replace function public.spry_autorev_bind(p_job uuid,p_review uuid,p_proposal_review uuid,p_qa jsonb,p_flags_clear boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare j public.spry_autorev_jobs%rowtype;r public.spry_blueprint_revisions%rowtype;f uuid;
begin
 perform pg_advisory_xact_lock(124914,11);
 select * into j from public.spry_autorev_jobs where id=p_job for update;
 if not found or j.state<>'drafting' or j.draft_revision is null or not j.saved then raise exception 'job is not drafting';end if;
 f:=spry_private.autorev_actor();
 if f is null then raise exception 'no enrolled founder';end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision) where b.client_id=j.client_id for update of b;
 if not found or r.revision<>j.draft_revision or r.state<>'needs_qa' then raise exception 'stale review candidate';end if;
 if p_proposal_review is null or p_proposal_review=p_review or not exists(select 1 from public.spry_assessment_reviews q join public.spry_publication_review_bindings x on x.review_id=q.id
  where q.id=p_review and q.actor=f and q.client_id=j.client_id and q.assessment_revision=r.assessment_revision+1 and q.purpose='publication_review'
  and q.verdict->>'verdict'='pass' and q.verdict->'findings'='[]'::jsonb and q.report_sha256=r.report_sha256 and q.proposal_sha256=r.proposal_sha256
  and x.export_json=r.export_json and x.snapshot_id is not distinct from r.research_snapshot_id)
  or not exists(select 1 from public.spry_assessment_reviews q join public.spry_publication_review_bindings x on x.review_id=q.id
  where q.id=p_proposal_review and q.id<>p_review and q.actor=f and q.client_id=j.client_id and q.assessment_revision=r.assessment_revision+1 and q.purpose='publication_review'
  and q.verdict->>'verdict'='pass' and q.verdict->'findings'='[]'::jsonb and q.report_sha256=r.report_sha256 and q.proposal_sha256=r.proposal_sha256
  and x.export_json=r.export_json and x.snapshot_id is not distinct from r.research_snapshot_id)
 then raise exception 'separate bound independent proposal review required';end if;
 update public.spry_blueprint_revisions set review_id=p_review,proposal_review_id=p_proposal_review,state='ready_for_founder_review' where client_id=j.client_id and revision=r.revision;
 update public.spry_autorev_jobs set state='ready',qa=p_qa,review_id=p_review,proposal_review_id=p_proposal_review,flags_clear=coalesce(p_flags_clear,false)=true,updated_at=now() where id=p_job;
 return true;
end $$;
revoke all on function public.spry_autorev_bind(uuid,uuid,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.spry_autorev_bind(uuid,uuid,uuid,jsonb,boolean) to service_role;

-- A job that failed (plain reason) or whose QA found something on the red list (held: the draft waits for the founder).
create or replace function public.spry_autorev_finish(p_job uuid,p_state text,p_qa jsonb,p_failure text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_state not in ('failed','held') then raise exception 'invalid job state';end if;
 update public.spry_autorev_jobs set state=p_state,qa=coalesce(p_qa,qa),failure=left(coalesce(p_failure,''),1000),updated_at=now() where id=p_job and state='drafting';
 return found;
end $$;
revoke all on function public.spry_autorev_finish(uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.spry_autorev_finish(uuid,text,jsonb,text) to service_role;

-- Option B: publish a clean, bound draft by itself. Returns false (the draft stays ready for the founder) unless the switch is on,
-- the draft is clean, nothing is held or paused and the order is still paid. The approval is recorded as AUTO with no signer.
create or replace function public.spry_autorev_release(p_job uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare j public.spry_autorev_jobs%rowtype;pa public.spry_autorev_policy%rowtype;pol public.spry_blueprint_policy_versions%rowtype;
 r public.spry_blueprint_revisions%rowtype;a public.spry_assessments%rowtype;v public.spry_assessment_reviews%rowtype;c public.spry_contacts%rowtype;f uuid;
begin
 perform pg_advisory_xact_lock(124914,11);
 select * into j from public.spry_autorev_jobs where id=p_job for update;
 if not found or j.state<>'ready' or not j.flags_clear or j.draft_revision is null then return false;end if;
 select * into pa from public.spry_autorev_policy where id;
 if not found or not pa.auto_send then return false;end if;
 f:=spry_private.autorev_actor();
 if f is null then return false;end if;
 select * into pol from public.spry_blueprint_policy_versions order by version desc limit 1;
 if not found or pol.global_pause then return false;end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision) where b.client_id=j.client_id for update of b;
 select * into a from public.spry_assessments where client_id=j.client_id for update;
 select * into c from public.spry_contacts where client_id=j.client_id for update;
 select * into v from public.spry_assessment_reviews where id=r.review_id;
 if r.revision is distinct from j.draft_revision or r.state<>'ready_for_founder_review' or c.id is null or c.stage='closed'
  or a.status<>'published' or a.revision<>r.assessment_revision+1
  or exists(select 1 from public.spry_blueprint_holds where client_id=j.client_id)
  or not exists(select 1 from public.spry_clients where id=j.client_id and service_tier<>'suspended')
  or not exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid')
  or exists(select 1 from public.spry_orders where contact_id=c.id and kind='implementation' and status in ('pending','paid'))
  or v.id is null or v.purpose<>'publication_review' or v.verdict->>'verdict' is distinct from 'pass' or v.verdict->'findings' is distinct from '[]'::jsonb
  or v.report_sha256<>r.report_sha256 or v.proposal_sha256<>r.proposal_sha256 or v.actor is distinct from f
  or r.proposal_review_id is null or r.proposal_review_id=r.review_id
  or (v.approved_proposal and (btrim(r.proposal)='' or not exists(select 1 from public.spry_assessment_reviews q where q.id=r.proposal_review_id and q.approved_proposal)))
  or not exists(select 1 from public.spry_publication_review_bindings b where b.review_id=r.review_id and b.export_json=r.export_json and b.snapshot_id is not distinct from r.research_snapshot_id)
  or not exists(select 1 from public.spry_assessment_reviews q join public.spry_publication_review_bindings x on x.review_id=q.id
   where q.id=r.proposal_review_id and q.actor=f and q.verdict->>'verdict'='pass' and q.verdict->'findings'='[]'::jsonb and q.report_sha256=r.report_sha256
   and q.proposal_sha256=r.proposal_sha256 and x.export_json=r.export_json and x.snapshot_id is not distinct from r.research_snapshot_id)
  or not exists(select 1 from public.spry_blueprint_publication_history where client_id=j.client_id)
 then return false;end if;
 update public.spry_autorev_jobs set state='releasing',updated_at=now() where id=p_job;
 insert into public.spry_blueprint_approvals(client_id,revision,actor,mechanism,report_sha256,export_sha256,proposal_sha256,research_snapshot_id,review_id,proposal_review_id,policy_version)
 values(j.client_id,r.revision,null,'AUTO',r.report_sha256,r.export_sha256,r.proposal_sha256,r.research_snapshot_id,r.review_id,r.proposal_review_id,pol.version);
 update public.spry_blueprint_revisions set state='approved',scheduled_release_at=null where client_id=j.client_id and revision=r.revision;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,policy_version,report_sha256)
 values(j.client_id,r.revision,'approve',f,'Approved automatically by the founder''s switch: both independent reviews were clean',pol.version,r.report_sha256);
 update public.spry_blueprint_revisions set state='releasing' where client_id=j.client_id and revision=r.revision;
 perform public.spry_publish_assessment_v2(j.client_id,a.revision,r.report,r.proposal,v.approved_proposal,f,r.review_id,r.research_snapshot_id,r.export_json);
 insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,research_snapshot_id,published_at,actor)
 select j.client_id,r.revision,r.report,r.report_sha256,r.export_json,x.proposal,r.review_id,r.research_snapshot_id,x.published_at,f
 from public.spry_assessment_publications x where x.client_id=j.client_id on conflict(client_id,revision) do nothing;
 update public.spry_blueprint_revisions set state='published',scheduled_release_at=null where client_id=j.client_id and revision=r.revision;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,policy_version,report_sha256)
 values(j.client_id,r.revision,'release',f,'Published automatically by the founder''s switch',pol.version,r.report_sha256);
 update public.spry_autorev_jobs set state='sent',updated_at=now() where id=p_job;
 return true;
end $$;
revoke all on function public.spry_autorev_release(uuid) from public,anon,authenticated;
grant execute on function public.spry_autorev_release(uuid) to service_role;

-- One finished job the founder has not been emailed about yet (ready, failed, held or sent), with everything the email shows.
create or replace function public.spry_autorev_next_announce() returns jsonb language plpgsql security definer set search_path='' as $$
declare j uuid;
begin
 select id into j from public.spry_autorev_jobs where announced_at is null and state in ('ready','failed','held','sent') order by updated_at limit 1;
 if j is null then return null;end if;
 return spry_private.autorev_job_json(j);
end $$;
revoke all on function public.spry_autorev_next_announce() from public,anon,authenticated;
grant execute on function public.spry_autorev_next_announce() to service_role;

create or replace function public.spry_autorev_mark_announced(p_job uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.spry_autorev_jobs set announced_at=now() where id=p_job and announced_at is null and state in ('ready','failed','held','sent');
 return found;
end $$;
revoke all on function public.spry_autorev_mark_announced(uuid) from public,anon,authenticated;
grant execute on function public.spry_autorev_mark_announced(uuid) to service_role;

-- Owner functions (the founder's signed-in session, the same gate as every other owner action).
create or replace function public.spry_autorev_set_policy(p_auto_send boolean,p_expected bigint,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p public.spry_autorev_policy%rowtype;why text:=btrim(coalesce(p_reason,''));
begin
 perform pg_advisory_xact_lock(124914,11);
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 if p_auto_send is null or length(why) not between 8 and 500 then raise exception 'a reason of 8 to 500 characters is required';end if;
 select * into p from public.spry_autorev_policy where id for update;
 if not found or p.version is distinct from p_expected then raise exception 'the switch changed; reload and try again';end if;
 update public.spry_autorev_policy set auto_send=p_auto_send,version=version+1,updated_by=auth.uid(),updated_at=now() where id returning * into p;
 insert into public.spry_autorev_policy_log(version,auto_send,actor,reason) values(p.version,p.auto_send,auth.uid(),why);
 return jsonb_build_object('auto_send',p.auto_send,'version',p.version,'updated_at',p.updated_at);
end $$;
revoke all on function public.spry_autorev_set_policy(boolean,bigint,text) from public,anon;
grant execute on function public.spry_autorev_set_policy(boolean,bigint,text) to authenticated;

create or replace function public.spry_autorev_overview(p_client uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare p public.spry_autorev_policy%rowtype;j public.spry_autorev_jobs%rowtype;
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select * into p from public.spry_autorev_policy where id;
 if p_client is not null then select * into j from public.spry_autorev_jobs where client_id=p_client order by created_at desc limit 1;end if;
 return jsonb_build_object('auto_send',p.auto_send,'version',p.version,'updated_at',p.updated_at,
  'log',coalesce((select jsonb_agg(jsonb_build_object('version',l.version,'auto_send',l.auto_send,'reason',l.reason,'at',l.created_at) order by l.id desc)
    from (select * from public.spry_autorev_policy_log order by id desc limit 5) l),'[]'::jsonb),
  'job',case when j.id is null then null else jsonb_build_object('id',j.id,'state',j.state,'window_label',j.window_label,'draft_revision',j.draft_revision,
    'draft_state',(select r.state from public.spry_blueprint_revisions r where r.client_id=j.client_id and r.revision=j.draft_revision),
    'failure',j.failure,'created_at',j.created_at,'updated_at',j.updated_at,'request_count',cardinality(j.request_ids),'qa',j.qa,'changes',j.changes) end);
end $$;
revoke all on function public.spry_autorev_overview(uuid) from public,anon;
grant execute on function public.spry_autorev_overview(uuid) to authenticated;

-- The three human-approval guards stay the rule; each gets ONE narrow opening that only spry_autorev_release_open can use.
-- Each replacement must hit exactly once or the migration stops (never a silent partial patch); re-running it is a no-op.
create temporary table autorev_swaps(sig text,old_text text,new_text text) on commit drop;
insert into autorev_swaps values
 ('public.spry_p18_human_approval_guard()',
  $o$ if new.actor is null or new.mechanism<>'OWNER' or not exists($o$,
  $n$ if new.mechanism='AUTO' and new.actor is null and public.spry_autorev_release_open(new.client_id,new.revision) then return new;end if;
 if new.actor is null or new.mechanism<>'OWNER' or not exists($n$),
 ('public.spry_p18_human_publication_guard()',
  $o$) then raise exception 'Authenticated human approval of the exact independently reviewed Blueprint is required'$o$,
  $n$) and not public.spry_autorev_release_open(new.client_id) then raise exception 'Authenticated human approval of the exact independently reviewed Blueprint is required'$n$),
 ('public.spry_guard_publication_binding()',
  $o$proposal_review.actor=approval.actor$o$,
  $n$(proposal_review.actor=approval.actor or approval.mechanism='AUTO')$n$);
do $migration$
declare fsig text;def text;s record;hits integer;
begin
 for fsig in select distinct v.sig from autorev_swaps v loop
  def:=pg_get_functiondef(to_regprocedure(fsig));
  if def is null then raise exception 'auto-revision: function % not found',fsig;end if;
  for s in select v.old_text,v.new_text from autorev_swaps v where v.sig=fsig loop
   if position(s.new_text in def)>0 then continue;end if; -- already applied
   hits:=(length(def)-length(replace(def,s.old_text,'')))/length(s.old_text);
   if hits<>1 then raise exception 'auto-revision: % has % copies of %',fsig,hits,s.old_text;end if;
   def:=replace(def,s.old_text,s.new_text);
  end loop;
  execute def;
 end loop;
end $migration$;

insert into public.spry_schema_version(migration) values('auto-revision') on conflict do nothing;
commit;
