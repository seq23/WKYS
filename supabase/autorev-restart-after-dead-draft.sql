-- Auto-revision after a dead draft (TEST walk 21 Dec 2026). A failed AI draft left its private copy as the client's current
-- revision, and the claim skips any client whose current revision is not published, so every later request from that
-- customer waited forever with no draft and no alarm. The same held after the founder rejected a draft.
-- Now a failed job's draft, or a rejected draft, on top restarts from the published revision underneath: the next job makes
-- a fresh private copy of it (the dead draft stays in the history, untouched). A draft waiting for the founder (held,
-- ready, needs_qa from a live job) is still never drafted over.
-- ADDITIVE ONLY and re-runnable: one new private function and three replaced service functions. No row changes.
begin;

-- The published revision a new job restarts from when the current revision is a dead draft: one the founder rejected, or an
-- AI draft whose job failed. NULL otherwise (published on top, or a draft still waiting for the founder, or the publication
-- does not match the latest published revision).
create or replace function spry_private.autorev_restart_base(p_client uuid) returns integer language sql stable security definer set search_path='' as $$
 select pr.revision
 from public.spry_blueprint_current cur
 join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
 join public.spry_assessment_publications pub on pub.client_id=cur.client_id
 join lateral (select x.revision,x.report,x.report_sha256 from public.spry_blueprint_revisions x
  where x.client_id=cur.client_id and x.state='published' order by x.revision desc limit 1) pr on true
 where cur.client_id=p_client and pr.revision<r.revision
  and pr.report_sha256=pub.report_sha256 and pr.report=pub.report
  and (r.state='rejected' or (r.state='needs_qa' and exists(select 1 from public.spry_autorev_jobs f
   where f.client_id=cur.client_id and f.state='failed' and f.draft_revision=r.revision)))
$$;
revoke all on function spry_private.autorev_restart_base(uuid) from public,anon,authenticated;

create or replace function public.spry_autorev_claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare c uuid;w jsonb;cut timestamptz;ids uuid[];mx timestamptz;j uuid;cur public.spry_blueprint_revisions%rowtype;lbl text;b integer;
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
  if not found then continue;end if;
  -- A failed or rejected draft on top restarts from the published version; a draft waiting for the founder is still left alone.
  b:=case when cur.state='published' then cur.revision else spry_private.autorev_restart_base(c) end;
  if b is null then continue;end if;
  select coalesce(max(covered_until),'-infinity'::timestamptz) into cut from public.spry_autorev_jobs where client_id=c;
  select array_agg(r.id order by r.created_at),max(r.created_at) into ids,mx from public.spry_portal_requests r
   where r.client_id=c and r.subject='Free revision request' and r.created_at>=(w->>'delivered_at')::timestamptz and r.created_at>cut;
  if ids is null then continue;end if;
  lbl:=case when coalesce((w->>'revision_used')::boolean,false) is not true and mx<=(w->>'revision_until')::timestamptz then 'inside' else 'outside' end;
  insert into public.spry_autorev_jobs(client_id,request_ids,covered_until,base_revision,window_label,lease_until)
  values(c,ids,mx,b,lbl,now()+interval '25 minutes') returning id into j;
  return spry_private.autorev_job_json(j);
 end loop;
 return null;
end $$;
revoke all on function public.spry_autorev_claim() from public,anon,authenticated;
grant execute on function public.spry_autorev_claim() to service_role;

create or replace function public.spry_autorev_get(p_job uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare j public.spry_autorev_jobs%rowtype;r public.spry_blueprint_revisions%rowtype;a public.spry_assessments%rowtype;f uuid;
begin
 select * into j from public.spry_autorev_jobs where id=p_job and state='drafting';
 if not found then raise exception 'job is not drafting';end if;
 f:=spry_private.autorev_actor();
 if f is null then raise exception 'no enrolled founder';end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision) where b.client_id=j.client_id;
 if r.state is distinct from 'published' and spry_private.autorev_restart_base(j.client_id)=j.base_revision then
  select * into r from public.spry_blueprint_revisions where client_id=j.client_id and revision=j.base_revision;
 end if;
 select * into a from public.spry_assessments where client_id=j.client_id;
 if r.revision is distinct from j.base_revision or r.state<>'published' then raise exception 'job baseline is stale';end if;
 return jsonb_build_object('client_id',j.client_id,'revision',r.revision,'assessment_revision',r.assessment_revision,'report',r.report,
  'export_json',r.export_json,'proposal',r.proposal,'research_snapshot_id',r.research_snapshot_id,'intake',coalesce(a.answers,'{}'::jsonb),'actor',f);
end $$;
revoke all on function public.spry_autorev_get(uuid) from public,anon,authenticated;
grant execute on function public.spry_autorev_get(uuid) to service_role;

create or replace function public.spry_autorev_start(p_job uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare j public.spry_autorev_jobs%rowtype;prior public.spry_blueprint_revisions%rowtype;src public.spry_blueprint_revisions%rowtype;pub public.spry_assessment_publications%rowtype;
 a public.spry_assessments%rowtype;f uuid;n integer;
begin
 perform pg_advisory_xact_lock(124914,11);
 select * into j from public.spry_autorev_jobs where id=p_job for update;
 if not found or j.state<>'drafting' or j.draft_revision is not null then raise exception 'job cannot start a draft';end if;
 f:=spry_private.autorev_actor();
 if f is null then raise exception 'no enrolled founder';end if;
 select r.* into prior from public.spry_blueprint_current cur join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
  where cur.client_id=j.client_id for update of cur;
 -- src is the version the copy is made from: the current one when it is published, else (a failed or rejected draft on top)
 -- the published revision underneath, which must be the job's base.
 if prior.state='published' then src:=prior;
 elsif spry_private.autorev_restart_base(j.client_id)=j.base_revision then
  select * into src from public.spry_blueprint_revisions where client_id=j.client_id and revision=j.base_revision;
 end if;
 select * into pub from public.spry_assessment_publications where client_id=j.client_id for update;
 select * into a from public.spry_assessments where client_id=j.client_id for update;
 if not found or pub.client_id is null or src.revision is distinct from j.base_revision or src.state is distinct from 'published' or a.status<>'published'
  or pub.report_sha256 is distinct from src.report_sha256 or pub.report is distinct from src.report
  or exists(select 1 from public.spry_blueprint_holds where client_id=j.client_id) then raise exception 'correction baseline stale or unverified';end if;
 insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,research_snapshot_id,published_at,actor)
 values(j.client_id,src.revision,pub.report,pub.report_sha256,pub.export_json,pub.proposal,pub.review_id,pub.research_snapshot_id,pub.published_at,f) on conflict do nothing;
 if not exists(select 1 from public.spry_blueprint_publication_history where client_id=j.client_id and revision=src.revision and report_sha256=pub.report_sha256)
 then raise exception 'publication archive conflict';end if;
 n:=prior.revision+1;
 insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,source_job,report,report_sha256,export_json,export_sha256,research_snapshot_id,review_id,proposal,proposal_sha256,state,change_note,actor)
 values(j.client_id,n,a.revision-1,null,src.report,src.report_sha256,src.export_json,src.export_sha256,src.research_snapshot_id,null,src.proposal,src.proposal_sha256,'needs_qa','AI-drafted client revision, not yet approved',null);
 update public.spry_blueprint_current set revision=n,updated_at=now() where client_id=j.client_id;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,report_sha256)
 values(j.client_id,n,'correction_start',f,'AI-drafted correction, not yet approved: client revision requested',src.report_sha256);
 update public.spry_autorev_jobs set draft_revision=n,updated_at=now() where id=p_job;
 return n;
end $$;
revoke all on function public.spry_autorev_start(uuid) from public,anon,authenticated;
grant execute on function public.spry_autorev_start(uuid) to service_role;

insert into public.spry_schema_version(migration) values('autorev-restart-after-dead-draft') on conflict do nothing;
commit;
