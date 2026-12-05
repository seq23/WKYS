-- WKYS P1.4A private owner editorial/cost control. Apply AFTER assessment-auto-publication.sql.
-- Deployment protocol: pause workers and drain running assessment drafts first.
begin;
do $$ begin
 if coalesce((select not paused from public.spry_automation_settings where id),true)
 or exists(select 1 from public.spry_automation_jobs where kind='assessment_draft' and state='running')
 then raise exception 'P1.4A requires paused, drained workers'; end if;
end $$;

create table public.spry_blueprint_owners(user_id uuid primary key references auth.users(id) on delete cascade);
create table public.spry_blueprint_policy_versions(
 version bigint generated always as identity primary key,
 margin_bps integer not null check(margin_bps between 0 and 9999),
 editorial_mode text not null check(editorial_mode in ('MANUAL_ALL','EXCEPTIONS_ONLY','AUTO_QA_PASS')),
 global_pause boolean not null default false,
 actor uuid references auth.users(id), reason text not null,
 created_at timestamptz not null default now()
);
-- Migration seed is an explicit baseline policy, not a runtime fallback.
insert into public.spry_blueprint_policy_versions(margin_bps,editorial_mode,global_pause,reason)
 values(6500,'MANUAL_ALL',false,'Approved P1.4A default; enroll owner separately before unlocking editorial operations');
create table public.spry_blueprint_holds(
 client_id uuid primary key references public.spry_clients(id) on delete cascade,
 reason text not null, actor uuid not null references auth.users(id), updated_at timestamptz not null default now()
);
create table public.spry_blueprint_revisions(
 client_id uuid not null references public.spry_clients(id) on delete cascade,
 revision integer not null check(revision between 1 and 10000),
 assessment_revision integer not null,
 source_job uuid references public.spry_automation_jobs(id),
 report text not null check(length(report) between 100 and 45000),
 report_sha256 text not null check(report_sha256 ~ '^[a-f0-9]{64}$'),
 export_json jsonb not null, export_sha256 text not null check(export_sha256 ~ '^[a-f0-9]{64}$'),
 research_snapshot_id uuid,
 review_id uuid, proposal_review_id uuid,
 proposal text not null default '', proposal_sha256 text not null,
 state text not null check(state in ('needs_qa','ready_for_founder_review','held','rejected','approved','releasing','published')),
 change_note text not null,
 actor uuid references auth.users(id), created_at timestamptz not null default now(),
 primary key(client_id,revision)
);
create table public.spry_blueprint_current(
 client_id uuid primary key references public.spry_clients(id) on delete cascade,
 revision integer not null,
 updated_at timestamptz not null default now(),
 foreign key(client_id,revision) references public.spry_blueprint_revisions(client_id,revision)
);
create table public.spry_blueprint_approvals(
 client_id uuid not null,revision integer not null,actor uuid references auth.users(id),
 mechanism text not null default 'OWNER' check(mechanism in ('OWNER','AUTO')),
 report_sha256 text not null, export_sha256 text not null,proposal_sha256 text not null,
 research_snapshot_id uuid,review_id uuid not null,proposal_review_id uuid,policy_version bigint not null references public.spry_blueprint_policy_versions(version),
 approved_at timestamptz not null default now(),
 primary key(client_id,revision),
 foreign key(client_id,revision) references public.spry_blueprint_revisions(client_id,revision)
);
-- Immutable historical publications; customer portal always reads the current published snapshot.
create table public.spry_blueprint_publication_history(
 client_id uuid not null references public.spry_clients(id), revision integer not null,
 report text not null,report_sha256 text not null,export_json jsonb not null,
 proposal text not null default '',review_id uuid not null,research_snapshot_id uuid,
 published_at timestamptz not null,actor uuid references auth.users(id),
 primary key(client_id,revision)
);
-- Append-only editorial decisions, including revoked approvals; private to enrolled owner.
create table public.spry_blueprint_editorial_events(
 id bigint generated always as identity primary key,
 client_id uuid not null references public.spry_clients(id),
 revision integer not null, action text not null check(action in ('hold','reject','resume','approve','release','correction_start')),
 actor uuid not null references auth.users(id),
 reason text not null default '', policy_version bigint references public.spry_blueprint_policy_versions(version),
 report_sha256 text not null, created_at timestamptz not null default now()
);
-- History and prior immutable revision content must never be rewritten or deleted.
create function public.spry_blueprint_content_immutable() returns trigger language plpgsql security invoker set search_path='' as $$
begin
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
create trigger spry_blueprint_content_immutable before update on public.spry_blueprint_revisions
 for each row execute function public.spry_blueprint_content_immutable();
create function public.spry_blueprint_history_immutable() returns trigger language plpgsql security invoker set search_path='' as $$
begin raise exception 'Published Blueprint history is append-only'; end $$;
create trigger spry_blueprint_history_immutable before update or delete on public.spry_blueprint_publication_history
 for each row execute function public.spry_blueprint_history_immutable();
create trigger spry_blueprint_events_immutable before update or delete on public.spry_blueprint_editorial_events
 for each row execute function public.spry_blueprint_history_immutable();
create trigger spry_blueprint_policy_immutable before update or delete on public.spry_blueprint_policy_versions
 for each row execute function public.spry_blueprint_history_immutable();
create table public.spry_blueprint_cost_items(
 client_id uuid not null references public.spry_clients(id) on delete cascade,
 proposal_revision integer not null check(proposal_revision>=0),
 attribution_id text not null check(length(attribution_id) between 3 and 120),
 category text not null check(category in ('implementation_labor','partners','ai_usage','infrastructure','qa','support_reserve','contingency','blueprint_fulfillment','other_attributable')),
 applicable boolean not null,
 quantity bigint not null check(quantity>=0),unit_rate_cents bigint not null check(unit_rate_cents>=0),
 total_cents bigint not null check(total_cents>=0),upper_bound_cents bigint not null check(upper_bound_cents>=0),
 currency text not null default 'USD' check(currency='USD'),
 source text not null check(length(source) between 10 and 1500),evidence_date date not null,
 evidence_status text not null check(evidence_status in ('quote','invoice','contract','documented_estimate','not_applicable')),
 confidence text not null check(confidence in ('high','medium','low','unknown')),
 responsible_party text not null check(length(responsible_party) between 2 and 180),
 updated_at timestamptz not null default now(),actor uuid not null references auth.users(id),
 primary key(client_id,proposal_revision,attribution_id),
 check((not applicable and evidence_status='not_applicable' and quantity=0 and unit_rate_cents=0 and total_cents=0 and upper_bound_cents=0)
    or (applicable and evidence_status<>'not_applicable' and quantity>0 and unit_rate_cents>0 and total_cents>0 and total_cents=quantity*unit_rate_cents and upper_bound_cents>=total_cents))
);
create table public.spry_blueprint_cost_audit(
 id bigint generated always as identity primary key,client_id uuid not null,proposal_revision integer not null,
 attribution_id text not null,actor uuid not null,action text not null,previous_record jsonb,
 next_record jsonb,reason text not null,created_at timestamptz not null default now()
);
create table public.spry_blueprint_rate_assumptions(
 id uuid primary key default gen_random_uuid(),name text not null unique,category text not null,
 unit_rate_cents bigint not null check(unit_rate_cents>0),currency text not null default 'USD' check(currency='USD'),
 source text not null,evidence_date date not null,actor uuid not null references auth.users(id),updated_at timestamptz not null default now()
);
create table public.spry_blueprint_rate_audit(
 id bigint generated always as identity primary key,name text not null,actor uuid not null references auth.users(id),
 previous_record jsonb,next_record jsonb,reason text not null,created_at timestamptz not null default now()
);
-- Owner-attested implementation scope; never trust buyer input to confer eligibility.
create table public.spry_blueprint_scope_attestations(
 client_id uuid not null, proposal_revision integer not null,
 bounded boolean not null,dependencies_resolved boolean not null,authorization_verified boolean not null,
 substantial boolean not null,enterprise_complexity boolean not null,
 unsafe boolean not null,unsupported boolean not null,self_service boolean not null,
 credit_requested boolean not null, scope_basis text not null check(length(scope_basis) between 12 and 1500),
 actor uuid not null references auth.users(id), updated_at timestamptz not null default now(),
 primary key(client_id,proposal_revision),foreign key(client_id,proposal_revision) references public.spry_blueprint_revisions(client_id,revision)
);
create table public.spry_blueprint_scope_audit(
 id bigint generated always as identity primary key,client_id uuid not null,proposal_revision integer not null,
 actor uuid not null references auth.users(id),previous_record jsonb,next_record jsonb,
 reason text not null,created_at timestamptz not null default now()
);
-- Only a provably pre-provider lifecycle attempt may be queued again; never clone a sent notice.
create table public.spry_blueprint_delivery_retry_audit(
 id bigint generated always as identity primary key,
 client_id uuid not null,revision integer not null,job_id uuid not null,
 previous_state text not null,reason text not null,
 actor uuid not null references auth.users(id),created_at timestamptz not null default now()
);
-- All private records are closed to customer, anonymous and ordinary founder roles.
do $$ declare t text;begin
 foreach t in array array['spry_blueprint_owners','spry_blueprint_policy_versions','spry_blueprint_holds','spry_blueprint_revisions','spry_blueprint_current','spry_blueprint_approvals','spry_blueprint_cost_items','spry_blueprint_cost_audit','spry_blueprint_rate_assumptions','spry_blueprint_rate_audit','spry_blueprint_scope_attestations','spry_blueprint_scope_audit','spry_blueprint_publication_history','spry_blueprint_delivery_retry_audit','spry_blueprint_editorial_events'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public,anon,authenticated',t);
 end loop;
end $$;

create function public.spry_blueprint_owner_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
 and exists(select 1 from public.spry_blueprint_owners o join public.spry_founders f on f.user_id=o.user_id where o.user_id=auth.uid())
 and spry_private.founder_session_allowed()
 and coalesce((auth.jwt()->>'aal')='aal2',false)
$$;
create function public.spry_blueprint_policy() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v public.spry_blueprint_policy_versions%rowtype;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select * into v from public.spry_blueprint_policy_versions order by version desc limit 1;
 if not found then raise exception 'policy unavailable';end if;
 return jsonb_build_object('version',v.version,'margin_bps',v.margin_bps,'editorial_mode',v.editorial_mode,'global_pause',v.global_pause,'created_at',v.created_at);
end $$;
create function public.spry_blueprint_set_policy(p_expected bigint,p_margin integer,p_mode text,p_pause boolean,p_reason text,p_confirm_lowering boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_policy public.spry_blueprint_policy_versions%rowtype;new_version bigint;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 perform pg_advisory_xact_lock(124914,11);
 select * into current_policy from public.spry_blueprint_policy_versions order by version desc limit 1 for update;
 if not found or current_policy.version is distinct from p_expected then raise exception 'policy version conflict';end if;
 if p_margin is null or p_margin not between 0 and 9999 or p_mode not in ('MANUAL_ALL','EXCEPTIONS_ONLY','AUTO_QA_PASS') or p_pause is null
 or length(trim(coalesce(p_reason,''))) not between 12 and 500 then raise exception 'invalid policy change';end if;
 if p_margin<current_policy.margin_bps and not coalesce(p_confirm_lowering,false) then raise exception 'lowering margin requires explicit confirmation';end if;
 insert into public.spry_blueprint_policy_versions(margin_bps,editorial_mode,global_pause,actor,reason)
 values(p_margin,p_mode,p_pause,auth.uid(),p_reason) returning version into new_version;
 -- Policy change atomically revokes unaccepted approvals, never edits customer publications or drains holds.
 delete from public.spry_blueprint_approvals a using public.spry_blueprint_current cur,
  public.spry_blueprint_revisions r where (r.client_id,r.revision)=(cur.client_id,cur.revision)
  and (a.client_id,a.revision)=(cur.client_id,cur.revision) and r.state not in ('published','releasing');
 -- A new active commercial/editorial policy invalidates existing unpublished review sign-off.
 -- Do not silently drain held/rejected records or disturb published customer artifacts.
 update public.spry_blueprint_revisions r set
  review_id=null,proposal_review_id=null,
  state=case when r.state in ('approved','ready_for_founder_review') then 'needs_qa' else r.state end
 from public.spry_blueprint_current cur where (r.client_id,r.revision)=(cur.client_id,cur.revision)
 and r.state not in ('published','releasing');
 return jsonb_build_object('version',new_version,'pending_rechecks',(select count(*) from public.spry_blueprint_current b
 join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(b.client_id,b.revision)
 where r.state in ('ready_for_founder_review','held')));
end $$;
create function public.spry_blueprint_queue() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select coalesce(jsonb_agg(jsonb_build_object('client_id',r.client_id,'revision',r.revision,'state',r.state,
 'created_at',r.created_at,'scope',a.answers->>'automation_scope','buyer',a.answers->>'buyer_family',
 'name',c.name,'report_sha256',r.report_sha256,'review_id',r.review_id,'proposal_review_id',r.proposal_review_id,
 'qa_status',case when r.review_id is null then 'NEEDS_QA' else 'PASS_RECEIPT' end,
 'qa_findings',coalesce((select q.verdict->'findings' from public.spry_assessment_reviews q where q.id=r.review_id),'[]'::jsonb),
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
create function public.spry_blueprint_get(p_client uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select jsonb_build_object('client_id',r.client_id,'revision',r.revision,'assessment_revision',r.assessment_revision,
 'report',r.report,'export_json',r.export_json,'research_snapshot_id',r.research_snapshot_id,
 'review_id',r.review_id,'proposal_review_id',r.proposal_review_id,'proposal',r.proposal,'state',r.state,'change_note',r.change_note,
 'history',(select coalesce(jsonb_agg(jsonb_build_object('revision',h.revision,'state',h.state,'actor',h.actor,'created_at',h.created_at,'change_note',h.change_note,'report_sha256',h.report_sha256) order by h.revision desc),'[]'::jsonb)
 from public.spry_blueprint_revisions h where h.client_id=r.client_id),
 'intake',a.answers,'held_reason',(select x.reason from public.spry_blueprint_holds x where x.client_id=r.client_id),
 'approved',exists(select 1 from public.spry_blueprint_approvals x where x.client_id=r.client_id and x.revision=r.revision),
 'paid_blueprint',exists(select 1 from public.spry_contacts c join public.spry_orders o on o.contact_id=c.id where c.client_id=r.client_id and o.kind='assessment' and o.status='paid'),
 'scope_attestation',(select to_jsonb(sa) from public.spry_blueprint_scope_attestations sa where sa.client_id=r.client_id and sa.proposal_revision=r.revision),
 'editorial_events',(select coalesce(jsonb_agg(jsonb_build_object('revision',ev.revision,'action',ev.action,'actor',ev.actor,'reason',ev.reason,'policy_version',ev.policy_version,'report_sha256',ev.report_sha256,'created_at',ev.created_at) order by ev.id desc),'[]'::jsonb) from public.spry_blueprint_editorial_events ev where ev.client_id=r.client_id)) into v
 from public.spry_blueprint_current b join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(b.client_id,b.revision)
 join public.spry_assessments a on a.client_id=r.client_id where b.client_id=p_client;
 return v;
end $$;
-- Owner may inspect any immutable prior version; never includes private economics.
create function public.spry_blueprint_get_version(p_client uuid,p_revision integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select jsonb_build_object('client_id',r.client_id,'revision',r.revision,'state',r.state,
  'report',r.report,'export_json',r.export_json,'proposal',r.proposal,'report_sha256',r.report_sha256,
  'review_id',r.review_id,'proposal_review_id',r.proposal_review_id,'created_at',r.created_at,
  'change_note',r.change_note,'research_snapshot_id',r.research_snapshot_id) into v
 from public.spry_blueprint_revisions r
 join public.spry_blueprint_current current_revision on current_revision.client_id=r.client_id
 where r.client_id=p_client and r.revision=p_revision and p_revision<=current_revision.revision;
 return v;
end $$;
create function public.spry_blueprint_save_revision(p_client uuid,p_expected integer,p_report text,p_export jsonb,p_proposal text,p_note text)
returns integer language plpgsql security definer set search_path='' as $$
declare old public.spry_blueprint_revisions%rowtype;n integer;h text;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select r.* into old from public.spry_blueprint_current b join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(b.client_id,b.revision)
 where b.client_id=p_client for update of b;
 if not found or old.revision<>p_expected or old.state in ('releasing','published') then raise exception 'stale revision or published snapshot';end if;
 if p_report is null or length(p_report) not between 100 and 45000 or p_export is null or octet_length(p_export::text)>200000
 or p_proposal is null or length(p_proposal)>20000 or length(trim(coalesce(p_note,''))) not between 8 and 500 then raise exception 'invalid editorial revision';end if;
 h:=encode(sha256(convert_to(p_report,'UTF8')),'hex');
 if p_export->>'report_sha256' is distinct from h or jsonb_typeof(p_export->'sections')<>'object' or
 p_export->'evidence' is distinct from old.export_json->'evidence' or
 p_export->'financial_inputs' is distinct from old.export_json->'financial_inputs' or
 p_export->'financial_model' is distinct from old.export_json->'financial_model' then raise exception 'revision violates verified evidence and server finances';end if;
 n:=old.revision+1;
 insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,source_job,report,report_sha256,export_json,export_sha256,research_snapshot_id,review_id,proposal,proposal_sha256,state,change_note,actor)
 values(p_client,n,old.assessment_revision,old.source_job,p_report,h,p_export,encode(sha256(convert_to(p_export::text,'UTF8')),'hex'),old.research_snapshot_id,null,p_proposal,encode(sha256(convert_to(p_proposal,'UTF8')),'hex'),'needs_qa',p_note,auth.uid());
 update public.spry_blueprint_current set revision=n,updated_at=now() where client_id=p_client;
 return n;
end $$;
-- Open a controlled correction without touching the live customer's published snapshot.
create function public.spry_blueprint_start_correction(p_client uuid,p_expected integer,p_note text)
returns integer language plpgsql security definer set search_path='' as $$
declare prior public.spry_blueprint_revisions%rowtype;pub public.spry_assessment_publications%rowtype;
 current_assessment public.spry_assessments%rowtype;n integer;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select r.* into prior from public.spry_blueprint_current cur join public.spry_blueprint_revisions r
 on (r.client_id,r.revision)=(cur.client_id,cur.revision) where cur.client_id=p_client for update of cur;
 select * into pub from public.spry_assessment_publications where client_id=p_client for update;
 select * into current_assessment from public.spry_assessments where client_id=p_client for update;
 if not found or pub.client_id is null or prior.revision is distinct from p_expected or prior.state<>'published' or current_assessment.status<>'published'
 or pub.report_sha256 is distinct from prior.report_sha256 or pub.report is distinct from prior.report
 or length(trim(coalesce(p_note,''))) not between 8 and 500 then raise exception 'correction baseline stale or unverified';end if;
 insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,research_snapshot_id,published_at,actor)
 values(p_client,prior.revision,pub.report,pub.report_sha256,pub.export_json,pub.proposal,pub.review_id,pub.research_snapshot_id,pub.published_at,auth.uid()) on conflict do nothing;
 if not exists(select 1 from public.spry_blueprint_publication_history where client_id=p_client and revision=prior.revision and report_sha256=pub.report_sha256)
 then raise exception 'publication archive conflict';end if;
 n:=prior.revision+1;
 insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,source_job,report,report_sha256,export_json,export_sha256,research_snapshot_id,review_id,proposal,proposal_sha256,state,change_note,actor)
 values(p_client,n,current_assessment.revision-1,null,prior.report,prior.report_sha256,prior.export_json,prior.export_sha256,prior.research_snapshot_id,null,prior.proposal,prior.proposal_sha256,'needs_qa',p_note,auth.uid());
 update public.spry_blueprint_current set revision=n,updated_at=now() where client_id=p_client;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,report_sha256)
 values(p_client,n,'correction_start',auth.uid(),p_note,prior.report_sha256);
 return n;
end $$;
create function public.spry_blueprint_bind_review(p_client uuid,p_revision integer,p_review uuid,p_proposal_review uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision)
 where b.client_id=p_client for update of b;
 if not found or r.revision<>p_revision or r.state not in ('needs_qa','held') then raise exception 'stale review candidate';end if;
 if p_proposal_review is null or p_proposal_review=p_review or not exists(select 1 from public.spry_assessment_reviews q join public.spry_publication_review_bindings x on x.review_id=q.id
 where q.id=p_review and q.actor=auth.uid() and q.client_id=p_client and q.assessment_revision=r.assessment_revision+1
 and q.purpose='publication_review' and q.verdict->>'verdict'='pass' and q.verdict->'findings'='[]'::jsonb
 and q.report_sha256=r.report_sha256 and q.proposal_sha256=r.proposal_sha256 and x.export_json=r.export_json
 and x.snapshot_id is not distinct from r.research_snapshot_id)
 or not exists(select 1 from public.spry_assessment_reviews q join public.spry_publication_review_bindings x on x.review_id=q.id
 where q.id=p_proposal_review and q.id<>p_review and q.actor=auth.uid() and q.client_id=p_client
 and q.assessment_revision=r.assessment_revision+1 and q.purpose='publication_review'
 and q.verdict->>'verdict'='pass' and q.verdict->'findings'='[]'::jsonb
 and q.report_sha256=r.report_sha256 and q.proposal_sha256=r.proposal_sha256
 and x.export_json=r.export_json and x.snapshot_id is not distinct from r.research_snapshot_id)
 then raise exception 'separate bound independent proposal review required';end if;
 update public.spry_blueprint_revisions set review_id=p_review,proposal_review_id=p_proposal_review,state='ready_for_founder_review' where client_id=p_client and revision=p_revision;
 return true;
end $$;
create function public.spry_blueprint_hold(p_client uuid,p_revision integer,p_action text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision)
 where b.client_id=p_client for update of b;
 if not found or r.revision<>p_revision or r.state in ('published','releasing') then raise exception 'stale candidate';end if;
 if p_action in ('hold','reject') then
  if length(trim(coalesce(p_reason,''))) not between 8 and 500 then raise exception 'reason required';end if;
  insert into public.spry_blueprint_holds(client_id,reason,actor) values(p_client,p_reason,auth.uid()) on conflict(client_id) do update set reason=excluded.reason,actor=excluded.actor,updated_at=now();
  update public.spry_blueprint_revisions set state=case when p_action='reject' then 'rejected' else 'held' end where client_id=p_client and revision=p_revision;
 elsif p_action='resume' then
  delete from public.spry_blueprint_holds where client_id=p_client;
  update public.spry_blueprint_revisions set state=case when review_id is not null then 'ready_for_founder_review' else 'needs_qa' end where client_id=p_client and revision=p_revision;
 else raise exception 'invalid hold action';end if;
 delete from public.spry_blueprint_approvals where client_id=p_client and revision=p_revision;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,report_sha256)
 values(p_client,p_revision,p_action,auth.uid(),coalesce(p_reason,''),r.report_sha256);
 return true;
end $$;
create function public.spry_blueprint_approve(p_client uuid,p_revision integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype;p public.spry_blueprint_policy_versions%rowtype;begin
 perform pg_advisory_xact_lock(124914,11);
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision)
 where b.client_id=p_client for update of b;
 select * into p from public.spry_blueprint_policy_versions order by version desc limit 1;
 if not found or r.revision is distinct from p_revision or r.state<>'ready_for_founder_review' or p.global_pause
 or exists(select 1 from public.spry_blueprint_holds where client_id=p_client) then raise exception 'review is held, stale or policy paused';end if;
 if r.review_id is null or not exists(select 1 from public.spry_assessment_reviews v join public.spry_publication_review_bindings b on b.review_id=v.id
 where v.id=r.review_id and v.client_id=p_client and v.verdict->>'verdict'='pass' and v.verdict->'findings'='[]'::jsonb
 and v.report_sha256=r.report_sha256 and v.proposal_sha256=r.proposal_sha256 and b.export_json=r.export_json and b.snapshot_id is not distinct from r.research_snapshot_id)
 then raise exception 'exact independent QA is required';end if;
 if exists(select 1 from public.spry_assessment_reviews q where q.id=r.review_id and q.purpose='publication_review')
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
 update public.spry_blueprint_revisions set state='approved' where client_id=p_client and revision=p_revision;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,policy_version,report_sha256)
 values(p_client,p_revision,'approve',auth.uid(),'Exact independently reviewed publication approved',p.version,r.report_sha256);
 return true;
end $$;
-- Release is the ONLY permitted publication route after this migration; the trigger rejects old direct RPCs.
create function public.spry_blueprint_release(p_client uuid,p_revision integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype;p public.spry_blueprint_policy_versions%rowtype;a public.spry_assessments%rowtype;v public.spry_assessment_reviews%rowtype;c public.spry_contacts%rowtype;begin
 perform pg_advisory_xact_lock(124914,11);
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision)
 where b.client_id=p_client for update of b;
 select * into p from public.spry_blueprint_policy_versions order by version desc limit 1;
 select * into a from public.spry_assessments where client_id=p_client for update;
 select * into c from public.spry_contacts where client_id=p_client for update;
 select * into v from public.spry_assessment_reviews where id=r.review_id;
 if r.revision is distinct from p_revision or r.state<>'approved' or p.global_pause or c.stage='closed'
 or a.revision<>r.assessment_revision+1 or (a.status='published' and r.revision<=1)
 or (a.status<>'published' and exists(select 1 from public.spry_assessment_publications where client_id=p_client))
 or exists(select 1 from public.spry_blueprint_holds where client_id=p_client)
 or not exists(select 1 from public.spry_clients where id=p_client and service_tier<>'suspended')
 or not exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid')
 or exists(select 1 from public.spry_orders where contact_id=c.id and kind='implementation' and status in ('pending','paid'))
 or not exists(select 1 from public.spry_blueprint_approvals x where x.client_id=p_client and x.revision=r.revision
 and x.report_sha256=r.report_sha256 and x.export_sha256=r.export_sha256 and x.proposal_sha256=r.proposal_sha256
 and x.policy_version=p.version and x.review_id=r.review_id and x.proposal_review_id is not distinct from r.proposal_review_id) then raise exception 'release preconditions not met';end if;
 update public.spry_blueprint_revisions set state='releasing' where client_id=p_client and revision=p_revision;
 if a.status='published' then
  -- Explicit published correction only: preserve the previous customer artifact before changing it.
  if v.purpose<>'publication_review' or not exists(select 1 from public.spry_blueprint_publication_history where client_id=p_client) then
   raise exception 'correction requires fresh independent publication review and preserved history';end if;
  perform public.spry_publish_assessment_v2(p_client,a.revision,r.report,r.proposal,false,auth.uid(),r.review_id,r.research_snapshot_id,r.export_json);
 elsif v.purpose='publication_review' then
  perform public.spry_publish_assessment_v2(p_client,a.revision,r.report,r.proposal,false,auth.uid(),r.review_id,r.research_snapshot_id,r.export_json);
 else
  if v.purpose not in ('draft_review','repair_review') or r.proposal<>'' then raise exception 'unsupported review receipt';end if;
  update public.spry_assessments set report=r.report,proposal='',proposal_approved=false,status='published',revision=revision+1,updated_at=now() where client_id=p_client;
  insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,research_snapshot_id,review_id)
  values(p_client,r.report,'',r.report_sha256,r.export_json,r.research_snapshot_id,r.review_id);
  update public.spry_contacts set stage='blueprint_delivered',updated_at=now() where id=c.id;
  insert into public.spry_funnel_audit(actor,action,target) values(auth.uid(),'report_publish',p_client);
 end if;
 insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,research_snapshot_id,published_at,actor)
 select p_client,p_revision,r.report,r.report_sha256,r.export_json,'',r.review_id,r.research_snapshot_id,x.published_at,auth.uid()
 from public.spry_assessment_publications x where x.client_id=p_client on conflict(client_id,revision) do nothing;
 update public.spry_blueprint_revisions set state='published' where client_id=p_client and revision=p_revision;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,policy_version,report_sha256)
 values(p_client,p_revision,'release',auth.uid(),'Published approved exact Blueprint revision',p.version,r.report_sha256);
 return true;
end $$;
-- Protect all manual/legacy publication pathways, including direct invocations by a service-role caller.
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
 and review.client_id=new.client_id and review.verdict->>'verdict'='pass' and review.verdict->'findings'='[]'::jsonb
 and review.report_sha256=r.report_sha256 and review.proposal_sha256=r.proposal_sha256
 and binding.export_json=r.export_json and binding.snapshot_id is not distinct from r.research_snapshot_id
 and (review.purpose<>'publication_review' or
   (r.proposal_review_id is not null and r.proposal_review_id<>r.review_id and
   exists(select 1 from public.spry_assessment_reviews proposal_review
    join public.spry_publication_review_bindings proposal_binding on proposal_binding.review_id=proposal_review.id
    where proposal_review.id=r.proposal_review_id and proposal_review.purpose='publication_review'
    and proposal_review.client_id=r.client_id and proposal_review.actor=approval.actor
    and proposal_review.verdict->>'verdict'='pass' and proposal_review.verdict->'findings'='[]'::jsonb
    and proposal_review.report_sha256=r.report_sha256 and proposal_review.proposal_sha256=r.proposal_sha256
    and proposal_binding.export_json=r.export_json and proposal_binding.snapshot_id is not distinct from r.research_snapshot_id)))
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
-- Preserve the existing spry_guard_publication_binding INSERT/UPDATE trigger from
-- assessment-publication-binding.sql; replacing its function upgrades both paths
-- without registering a second duplicate trigger.
-- Worker-only automatic release of fresh candidates under the current audited policy.
-- Existing holds and existing queued candidates are NEVER drained by a mode change.
create function public.spry_blueprint_auto_publish(p_client uuid,p_revision integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype;p public.spry_blueprint_policy_versions%rowtype;a public.spry_assessments%rowtype;
 c public.spry_contacts%rowtype;safe_scope text;has_risk boolean;begin
 perform pg_advisory_xact_lock(124914,11);
 select * into p from public.spry_blueprint_policy_versions order by version desc limit 1;
 if not found or p.global_pause or p.editorial_mode='MANUAL_ALL' then return false;end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision)
 where b.client_id=p_client for update of b;
 select * into a from public.spry_assessments where client_id=p_client for update;
 select * into c from public.spry_contacts where client_id=p_client for update;
 if not found or r.revision is distinct from p_revision or r.revision<>1 or r.state<>'ready_for_founder_review'
 or a.status<>'review' or a.revision<>r.assessment_revision+1 or c.stage<>'founder_review'
 or exists(select 1 from public.spry_blueprint_holds where client_id=p_client)
 or not exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid')
 or exists(select 1 from public.spry_orders where contact_id=c.id and kind='implementation' and status in ('pending','paid'))
 or not exists(select 1 from public.spry_clients where id=p_client and service_tier<>'suspended') then return false;end if;
 safe_scope:=a.answers->>'automation_scope';
 has_risk:=safe_scope is null or safe_scope not in ('personal','business','multi_venture','combined','department','division','initiative','portfolio_company')
 or coalesce(a.answers::text ~* '(?:HIPAA|PHI|patient|banking|regulated decision|cardholder|medical records|passwords|payment credentials|cross.company sharing)',false)
 or coalesce(r.report ~* '(?:unverified access granted|without authorization|guaranteed financial return|customer private key)',false);
 if has_risk or (p.editorial_mode='EXCEPTIONS_ONLY' and safe_scope not in ('personal','business','department'))
 or not exists(select 1 from public.spry_assessment_reviews q join public.spry_publication_review_bindings x on x.review_id=q.id
 where q.id=r.review_id and q.verdict->>'verdict'='pass' and q.verdict->'findings'='[]'::jsonb and q.report_sha256=r.report_sha256
 and x.export_json=r.export_json and x.snapshot_id is not distinct from r.research_snapshot_id) then return false;end if;
 insert into public.spry_blueprint_approvals(client_id,revision,actor,mechanism,report_sha256,export_sha256,proposal_sha256,research_snapshot_id,review_id,policy_version)
 values(p_client,p_revision,null,'AUTO',r.report_sha256,r.export_sha256,r.proposal_sha256,r.research_snapshot_id,r.review_id,p.version);
 update public.spry_blueprint_revisions set state='releasing' where client_id=p_client and revision=p_revision;
 update public.spry_assessments set report=r.report,proposal='',proposal_approved=false,status='published',revision=revision+1,updated_at=now() where client_id=p_client;
 insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,research_snapshot_id,review_id)
 values(p_client,r.report,'',r.report_sha256,r.export_json,r.research_snapshot_id,r.review_id);
 update public.spry_contacts set stage='blueprint_delivered',updated_at=now() where id=c.id;
 insert into public.spry_funnel_audit(action,target) values('report_publish',p_client);
 update public.spry_blueprint_revisions set state='published' where client_id=p_client and revision=p_revision;
 insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,research_snapshot_id,published_at,actor)
 select p_client,p_revision,r.report,r.report_sha256,r.export_json,'',r.review_id,r.research_snapshot_id,x.published_at,null
 from public.spry_assessment_publications x where x.client_id=p_client on conflict(client_id,revision) do nothing;
 return true;
end $$;
revoke all on function public.spry_blueprint_auto_publish(uuid,integer) from public,anon,authenticated;
grant execute on function public.spry_blueprint_auto_publish(uuid,integer) to service_role;

-- Replaces auto-publish: store a private candidate after independently reviewed job completes.
create or replace function public.spry_finish_and_publish_assessment(p_job uuid,p_lease uuid,p_report text,p_review text,p_receipt uuid,p_snapshot uuid,p_export jsonb)
returns text language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;c public.spry_contacts%rowtype;a public.spry_assessments%rowtype;h text;outcome text;begin
 select * into j from public.spry_automation_jobs where id=p_job for update;
 if not found or j.state<>'running' or j.lease_id is distinct from p_lease or p_lease is null or j.lease_until<=clock_timestamp() then return 'lease_lost';end if;
 select * into c from public.spry_contacts where id=j.contact_id for update;
 select * into a from public.spry_assessments where client_id=c.client_id for update;
 h:=encode(sha256(convert_to(p_report,'UTF8')),'hex');
 if not exists(select 1 from public.spry_assessment_reviews v join public.spry_ai_reservations x on x.id=v.id
 join public.spry_publication_review_bindings b on b.review_id=v.id join public.spry_assessment_research_snapshots s on s.id=b.snapshot_id
 where v.id=p_receipt and v.client_id=c.client_id and v.assessment_revision=j.draft_revision and v.purpose in ('draft_review','repair_review')
 and v.actor is null and v.verdict->>'verdict'='pass' and v.verdict->'findings'='[]'::jsonb
 and v.report_sha256=h and x.assessment_job_id=j.id and x.assessment_attempt=j.attempts
 and s.job_id=j.id and s.attempt=j.attempts and s.draft_revision=j.draft_revision and s.client_id=c.client_id
 and b.snapshot_id=p_snapshot and b.export_json=p_export and p_export->>'report_sha256'=h)
 then return public.spry_finish_assessment_job(p_job,p_lease,'failed','PUBLICATION_BINDING_MISSING','','','[]'::jsonb);end if;
 if a.status='published' or exists(select 1 from public.spry_assessment_publications where client_id=c.client_id)
 or exists(select 1 from public.spry_blueprint_current where client_id=c.client_id) then
 return public.spry_finish_assessment_job(p_job,p_lease,'failed','PUBLICATION_CONFLICT','','','[]'::jsonb);end if;
 outcome:=public.spry_finish_assessment_job(p_job,p_lease,'done','',p_report,p_review,'[]'::jsonb);
 if outcome<>'done' then return outcome;end if;
 insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,source_job,report,report_sha256,export_json,export_sha256,research_snapshot_id,review_id,proposal,proposal_sha256,state,change_note)
 values(c.client_id,1,j.draft_revision,j.id,p_report,h,p_export,encode(sha256(convert_to(p_export::text,'UTF8')),'hex'),p_snapshot,p_receipt,'',encode(sha256(convert_to('','UTF8')),'hex'),'ready_for_founder_review','Original independent AI-reviewed draft');
 insert into public.spry_blueprint_current(client_id,revision) values(c.client_id,1);
 if public.spry_blueprint_auto_publish(c.client_id,1) then
 update public.spry_automation_jobs set receipt='Owner-policy automatic release: exact QA-passed Blueprint published' where id=j.id;
else
 update public.spry_automation_jobs set receipt='Private Blueprint candidate awaiting editorial release' where id=j.id;
end if;
 return 'done';
end $$;
-- Audit private cost mutations (old and new versions, actor, stated reason in session GUC).
create function public.spry_blueprint_cost_audit_trigger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.spry_blueprint_cost_audit(client_id,proposal_revision,attribution_id,actor,action,previous_record,next_record,reason)
 values(coalesce(new.client_id,old.client_id),coalesce(new.proposal_revision,old.proposal_revision),coalesce(new.attribution_id,old.attribution_id),
 coalesce(new.actor,old.actor),TG_OP,to_jsonb(old),to_jsonb(new),coalesce(nullif(current_setting('wkys.cost_reason',true),''),'Owner-recorded cost evidence update'));
 return coalesce(new,old);
end $$;
create trigger spry_blueprint_cost_audited after insert or update or delete on public.spry_blueprint_cost_items
for each row execute function public.spry_blueprint_cost_audit_trigger();
-- Private economics and delivery audit receipts are immutable after insertion.
-- The owner may correct evidence by writing a new audited update, never by rewriting history.
create trigger spry_blueprint_cost_audit_immutable before update or delete on public.spry_blueprint_cost_audit
 for each row execute function public.spry_blueprint_history_immutable();
create trigger spry_blueprint_rate_audit_immutable before update or delete on public.spry_blueprint_rate_audit
 for each row execute function public.spry_blueprint_history_immutable();
create trigger spry_blueprint_scope_audit_immutable before update or delete on public.spry_blueprint_scope_audit
 for each row execute function public.spry_blueprint_history_immutable();
create trigger spry_blueprint_retry_audit_immutable before update or delete on public.spry_blueprint_delivery_retry_audit
 for each row execute function public.spry_blueprint_history_immutable();
create function public.spry_blueprint_cost_save(p_client uuid,p_revision integer,p_item jsonb,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare current_rev integer;current_state text;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select cur.revision,r.state into current_rev,current_state from public.spry_blueprint_current cur
 join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
 where cur.client_id=p_client for update of cur;
 if current_rev is null or current_rev<>p_revision or current_state in ('published','releasing') or length(trim(coalesce(p_reason,''))) not between 8 and 500 then raise exception 'stale, immutable or unexplained costs';end if;
 if p_item->>'category' not in ('implementation_labor','partners','ai_usage','infrastructure','qa','support_reserve','contingency','blueprint_fulfillment','other_attributable')
 or p_item->>'currency' is distinct from 'USD' then raise exception 'invalid cost category/currency';end if;
 perform set_config('wkys.cost_reason',p_reason,true);
 insert into public.spry_blueprint_cost_items(client_id,proposal_revision,attribution_id,category,applicable,quantity,unit_rate_cents,total_cents,upper_bound_cents,currency,source,evidence_date,evidence_status,confidence,responsible_party,actor)
 values(p_client,p_revision,p_item->>'attribution_id',p_item->>'category',(p_item->>'applicable')::boolean,(p_item->>'quantity')::bigint,(p_item->>'unit_rate_cents')::bigint,(p_item->>'total_cents')::bigint,(p_item->>'upper_bound_cents')::bigint,
 p_item->>'currency',p_item->>'source',(p_item->>'evidence_date')::date,p_item->>'evidence_status',p_item->>'confidence',p_item->>'responsible_party',auth.uid())
 on conflict(client_id,proposal_revision,attribution_id) do update set category=excluded.category,applicable=excluded.applicable,quantity=excluded.quantity,
 unit_rate_cents=excluded.unit_rate_cents,total_cents=excluded.total_cents,upper_bound_cents=excluded.upper_bound_cents,
 source=excluded.source,evidence_date=excluded.evidence_date,evidence_status=excluded.evidence_status,confidence=excluded.confidence,responsible_party=excluded.responsible_party,updated_at=now(),actor=auth.uid();
 -- A changed cost basis can change the commercial route. Never reuse a prior QA
 -- receipt or owner approval for this revision, including unpublished corrections.
 delete from public.spry_blueprint_approvals where client_id=p_client and revision=p_revision;
 update public.spry_blueprint_revisions set review_id=null,proposal_review_id=null,
  state=case when state in ('approved','ready_for_founder_review') then 'needs_qa' else state end
 where client_id=p_client and revision=p_revision;
 return true;
end $$;
create function public.spry_blueprint_cost_list(p_client uuid,p_revision integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by category,attribution_id),'[]'::jsonb) into v from public.spry_blueprint_cost_items x where client_id=p_client and proposal_revision=p_revision;
 return v;
end $$;
create function public.spry_blueprint_rate_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by category,name),'[]'::jsonb) into v from public.spry_blueprint_rate_assumptions x;
 return v;
end $$;
create function public.spry_blueprint_rate_save(p_name text,p_category text,p_rate bigint,p_source text,p_date date,p_reason text,p_expected timestamptz default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare previous public.spry_blueprint_rate_assumptions%rowtype;old_record jsonb;new_record jsonb;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 if p_name is null or p_name !~ '^[a-zA-Z0-9_.: -]{3,100}$' or p_category not in ('implementation_labor','partners','ai_usage','infrastructure','qa','support_reserve','contingency','blueprint_fulfillment','other_attributable')
 or p_rate is null or p_rate<=0 or p_rate>9007199254740991 or p_source is null or length(trim(p_source)) not between 10 and 1500
 or p_date is null or length(trim(coalesce(p_reason,''))) not between 8 and 500 then raise exception 'invalid dated private rate evidence';end if;
 select * into previous from public.spry_blueprint_rate_assumptions where name=p_name for update;
 if found then
  if p_expected is distinct from previous.updated_at then raise exception 'reusable cost rate changed; reload before update';end if;
  old_record:=to_jsonb(previous);
  update public.spry_blueprint_rate_assumptions set category=p_category,unit_rate_cents=p_rate,source=p_source,evidence_date=p_date,actor=auth.uid(),updated_at=clock_timestamp() where name=p_name;
 else
  if p_expected is not null then raise exception 'expected rate version no longer exists';end if;
  insert into public.spry_blueprint_rate_assumptions(name,category,unit_rate_cents,source,evidence_date,actor) values(p_name,p_category,p_rate,p_source,p_date,auth.uid());
 end if;
 select to_jsonb(x) into new_record from public.spry_blueprint_rate_assumptions x where name=p_name;
 insert into public.spry_blueprint_rate_audit(name,actor,previous_record,next_record,reason) values(p_name,auth.uid(),old_record,new_record,p_reason);
 return true;
end $$;
-- Exact owner scope attestation, audit and optimistic revision checking.
create function public.spry_blueprint_attest_scope(p_client uuid,p_revision integer,p_flags jsonb,p_basis text,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare current_rev integer;current_state text; old_row jsonb; new_row jsonb; required_key text;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select cur.revision,r.state into current_rev,current_state from public.spry_blueprint_current cur
 join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
 where cur.client_id=p_client for update of cur;
 if current_rev is null or current_rev<>p_revision or current_state in ('published','releasing') or length(trim(coalesce(p_basis,''))) not between 12 and 1500
 or length(trim(coalesce(p_reason,''))) not between 8 and 500
 or jsonb_typeof(p_flags)<>'object' then raise exception 'stale or invalid scope attestation';end if;
 foreach required_key in array array['bounded','dependencies_resolved','authorization_verified','substantial','enterprise_complexity','unsafe','unsupported','self_service','credit_requested'] loop
  if jsonb_typeof(p_flags->required_key) is distinct from 'boolean' then raise exception 'missing independently evaluated scope flag %',required_key;end if;
 end loop;
 select to_jsonb(x) into old_row from public.spry_blueprint_scope_attestations x where client_id=p_client and proposal_revision=p_revision;
 insert into public.spry_blueprint_scope_attestations(client_id,proposal_revision,bounded,dependencies_resolved,authorization_verified,substantial,enterprise_complexity,unsafe,unsupported,self_service,credit_requested,scope_basis,actor)
 values(p_client,p_revision,(p_flags->>'bounded')::boolean,(p_flags->>'dependencies_resolved')::boolean,(p_flags->>'authorization_verified')::boolean,
 (p_flags->>'substantial')::boolean,(p_flags->>'enterprise_complexity')::boolean,(p_flags->>'unsafe')::boolean,(p_flags->>'unsupported')::boolean,
 (p_flags->>'self_service')::boolean,(p_flags->>'credit_requested')::boolean,p_basis,auth.uid())
 on conflict(client_id,proposal_revision) do update set bounded=excluded.bounded,dependencies_resolved=excluded.dependencies_resolved,
 authorization_verified=excluded.authorization_verified,substantial=excluded.substantial,enterprise_complexity=excluded.enterprise_complexity,
 unsafe=excluded.unsafe,unsupported=excluded.unsupported,self_service=excluded.self_service,credit_requested=excluded.credit_requested,
 scope_basis=excluded.scope_basis,updated_at=now(),actor=auth.uid();
 select to_jsonb(x) into new_row from public.spry_blueprint_scope_attestations x where client_id=p_client and proposal_revision=p_revision;
 insert into public.spry_blueprint_scope_audit(client_id,proposal_revision,actor,previous_record,next_record,reason)
 values(p_client,p_revision,auth.uid(),old_row,new_row,p_reason);
 -- Scope changes are material to both report/proposal review and commercial route.
 -- Keep holds/rejections intact; require fresh, independent review before any release.
 delete from public.spry_blueprint_approvals where client_id=p_client and revision=p_revision;
 update public.spry_blueprint_revisions set review_id=null,proposal_review_id=null,
  state=case when state in ('approved','ready_for_founder_review') then 'needs_qa' else state end
 where client_id=p_client and revision=p_revision;
 return true;
end $$;
-- Private delivery status uses the SAME published lifecycle outbox and provider receipts as the rest of WKYS.
create function public.spry_blueprint_delivery_status(p_client uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v jsonb;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select jsonb_build_object('revision',r.revision,'publication_sha256',pub.report_sha256,
  'published_at',pub.published_at,'job_id',j.id,'state',coalesce(j.state,'not_queued'),
  'provider_delivery',coalesce(receipt.delivery_status,'not_queued'),
  'attempts',coalesce(j.attempts,0),'error_code',coalesce(j.error_code,''),
  'requires_reconciliation',coalesce(receipt.delivery_status in ('uncertain','bounced','complained','provider_accepted'),false)) into v
 from public.spry_blueprint_current cur
 join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
 join public.spry_assessment_publications pub on pub.client_id=cur.client_id
 join public.spry_contacts c on c.client_id=cur.client_id
 left join public.spry_lifecycle_jobs j on j.dedupe_key=c.id::text||':blueprint_ready:'||case when r.revision=1 then 'once' else 'revision-'||r.revision::text end
 left join public.spry_lifecycle_delivery_receipts receipt on receipt.id=j.id
 where cur.client_id=p_client and r.state='published' and pub.report_sha256=r.report_sha256;
 return coalesce(v,jsonb_build_object('state','not_published_or_correction_pending'));
end $$;
create function public.spry_blueprint_retry_delivery(p_client uuid,p_revision integer,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_rev public.spry_blueprint_revisions%rowtype; contact_id uuid;delivery_key text;
 eligible_record public.spry_lifecycle_eligible%rowtype; job public.spry_lifecycle_jobs%rowtype;previous text;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 if length(trim(coalesce(p_reason,''))) not between 8 and 500 then raise exception 'delivery evidence reason required';end if;
 select r.* into current_rev from public.spry_blueprint_current cur join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
 where cur.client_id=p_client for update of cur;
 if not found or current_rev.revision is distinct from p_revision or current_rev.state<>'published'
 or not exists(select 1 from public.spry_assessment_publications p where p.client_id=p_client and p.report_sha256=current_rev.report_sha256)
 then raise exception 'stale or unpublished correction';end if;
 select id into contact_id from public.spry_contacts where client_id=p_client;
 delivery_key:=contact_id::text||':blueprint_ready:'||case when p_revision=1 then 'once' else 'revision-'||p_revision::text end;
 select * into eligible_record from public.spry_lifecycle_eligible where dedupe_key=delivery_key;
 if not found or eligible_record.kind<>'blueprint_ready' or eligible_record.contact_id<>contact_id then raise exception 'delivery currently ineligible';end if;
 select * into job from public.spry_lifecycle_jobs where dedupe_key=delivery_key for update;
 if found then
  if job.provider_id is not null or job.state not in ('failed','skipped') or
  exists(select 1 from public.spry_lifecycle_payloads p where p.job_id=job.id)
  then raise exception 'delivery may have been sent; reconcile original provider receipt, never resend';end if;
  previous:=job.state;
  update public.spry_lifecycle_jobs set state='queued',attempts=0,error_code='',lease_id=null,lease_until=null,updated_at=now() where id=job.id;
 else
  previous:='not_queued';
  insert into public.spry_lifecycle_jobs(contact_id,kind,dedupe_key,due_at)
  values(contact_id,'blueprint_ready',delivery_key,eligible_record.due_at) returning * into job;
 end if;
 insert into public.spry_blueprint_delivery_retry_audit(client_id,revision,job_id,previous_state,reason,actor)
 values(p_client,p_revision,job.id,previous,p_reason,auth.uid());
 return jsonb_build_object('state','queued','id',job.id,'same_event_key',delivery_key,'automatically_dispatched',false);
end $$;
-- Append a distinct publication-revision event to existing lifecycle eligibility without replacing its other pathways.
-- The existing sender still handles provider payload binding, signed webhook receipts, suppression and idempotency.
do $$ declare original_definition text;begin
 original_definition:=regexp_replace(pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,true),';[[:space:]]*$','');
 if original_definition is null then raise exception 'existing lifecycle eligibility view required';end if;
 execute 'create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as '||
 'select * from ('||original_definition||') as existing_eligible union all '
 ||'select c.id as contact_id,''blueprint_ready''::text as kind,'
 ||'(c.id::text||'':blueprint_ready:revision-''||h.revision::text) as dedupe_key,h.published_at as due_at '
 ||'from public.spry_blueprint_publication_history h '
 ||'join public.spry_blueprint_current cur on cur.client_id=h.client_id and cur.revision=h.revision '
 ||'join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision) and r.state=''published'' '
 ||'join public.spry_assessment_publications pub on pub.client_id=h.client_id and pub.report_sha256=h.report_sha256 '
 ||'join public.spry_contacts c on c.client_id=h.client_id '
 ||'join public.spry_clients w on w.id=h.client_id and w.service_tier=''assessment'' '
 ||'join public.spry_marketing_preferences preference on preference.contact_id=c.id and preference.suppressed_at is null '
 ||'join public.spry_launch_settings setting on setting.id and h.published_at>=setting.started_at '
 ||'join public.spry_campaign_templates template on template.kind=''blueprint_ready'' and template.enabled and not template.marketing '
 ||'where h.revision>1 and h.published_at<=now() and c.stage<>''closed'' and not c.service_email_opt_out '
 ||'and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind=''assessment'' and o.status=''paid'')';
end $$;
-- Controlled P1.4A publication-review reservation continuation.
-- Replaces the original three-lifetime-review cap that could strand a second revision
-- after its two mandatory independently metered QA calls. No external provider calls here.
create or replace function public.spry_reserve_assessment_provider(p_provider text,p_purpose text,p_model text,p_input bigint,p_output bigint,p_job uuid,p_lease uuid,p_client uuid,p_revision integer,p_actor uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;c public.spry_contacts%rowtype;a public.spry_assessments%rowtype;cfg public.spry_ai_budget%rowtype;cid uuid;rev integer;actor uuid;rid uuid;cost bigint;used bigint;life bigint;research_used bigint;ir bigint;orr bigint;is_model boolean;begin
 if p_provider is null or p_purpose is null or p_model is null or p_input is null or p_output is null then return null;end if;
 is_model:=p_provider='openai';
 if p_job is not null then
  select * into j from public.spry_automation_jobs where id=p_job for update;
  if not found or j.kind<>'assessment_draft' or j.state<>'running' or not j.attempt_started or p_lease is null or j.lease_id is distinct from p_lease or j.lease_until<=clock_timestamp() or j.attempts not between 1 and 3 then return null;end if;
  select * into c from public.spry_contacts where id=j.contact_id for update;
  select * into a from public.spry_assessments where client_id=c.client_id for update;
  if not found or j.dedupe_key is distinct from 'draft-v2:'||c.client_id::text or a.revision is distinct from j.draft_revision or a.draft_status<>'running' or a.status not in ('submitted','review') then return null;end if;
  if is_model and (p_purpose not in ('generation','draft_review','repair','repair_review') or j.attempt_ai_calls>=4 or j.ai_calls>=12 or exists(select 1 from public.spry_ai_reservations r where r.assessment_job_id=j.id and r.assessment_attempt=j.attempts and r.purpose=p_purpose)) then return null;end if;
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
  if p_input not between 1 and 1000000 or p_output not between 1 and 6000 then return null;end if;
  if p_purpose in ('draft_review','repair_review','publication_review') and cfg.review_model<>'' then
   if p_model<>cfg.review_model then return null;end if;ir:=cfg.review_input_microusd_per_token;orr:=cfg.review_output_microusd_per_token;
  else if p_model<>cfg.model then return null;end if;ir:=cfg.input_microusd_per_token;orr:=cfg.output_microusd_per_token;end if;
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
-- Preserve closed tables and grant ONLY owner-guarded RPCs; worker remains service-only.
do $$ declare fn text;begin
 foreach fn in array array['spry_blueprint_owner_allowed()','spry_blueprint_policy()','spry_blueprint_set_policy(bigint,integer,text,boolean,text,boolean)',
 'spry_blueprint_queue()','spry_blueprint_get(uuid)','spry_blueprint_get_version(uuid,integer)','spry_blueprint_save_revision(uuid,integer,text,jsonb,text,text)',
 'spry_blueprint_start_correction(uuid,integer,text)','spry_blueprint_bind_review(uuid,integer,uuid,uuid)','spry_blueprint_hold(uuid,integer,text,text)',
 'spry_blueprint_approve(uuid,integer)','spry_blueprint_release(uuid,integer)','spry_blueprint_cost_save(uuid,integer,jsonb,text)','spry_blueprint_cost_list(uuid,integer)','spry_blueprint_attest_scope(uuid,integer,jsonb,text,text)','spry_blueprint_rate_list()','spry_blueprint_rate_save(text,text,bigint,text,date,text,timestamptz)',
 'spry_blueprint_delivery_status(uuid)','spry_blueprint_retry_delivery(uuid,integer,text)'] loop
 execute format('revoke all on function public.%s from public,anon,authenticated',fn);
 execute format('grant execute on function public.%s to authenticated',fn);
 end loop;
end $$;
revoke all on function public.spry_finish_and_publish_assessment(uuid,uuid,text,text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.spry_finish_and_publish_assessment(uuid,uuid,text,text,uuid,uuid,jsonb) to service_role;
commit;
