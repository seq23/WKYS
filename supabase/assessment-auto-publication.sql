-- Additive; pause/drain before applying. Existing publications remain readable.
begin;
do $$ begin
 if not coalesce((select paused from public.spry_automation_settings where id),false)
 or exists(select 1 from public.spry_automation_jobs where kind='assessment_draft' and state='running')
 then raise exception 'pause and drain assessment workers first'; end if;
end $$;
create or replace function public.spry_record_bound_publication_review(p_id uuid,p_report_sha256 text,p_proposal_sha256 text,p_approved boolean,p_verdict jsonb,p_snapshot uuid,p_export jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare cid uuid; rev integer; receipt uuid; jobid uuid; attemptno integer;
begin
 select client_id,assessment_revision,assessment_job_id,assessment_attempt into cid,rev,jobid,attemptno from public.spry_ai_reservations where id=p_id and purpose in ('publication_review','draft_review','repair_review');
 if not found or p_export is null or jsonb_typeof(p_export) is distinct from 'object'
 or p_export->>'version' is distinct from '1'
 or p_export->>'report_sha256' is distinct from p_report_sha256
 or jsonb_typeof(p_export->'sections') is distinct from 'object'
 or jsonb_typeof(p_export->'financial_model') is distinct from 'object'
 or jsonb_typeof(p_export->'financial_inputs') is distinct from 'object'
 or jsonb_typeof(p_export->'evidence') is distinct from 'array'
 or octet_length(p_export::text)>200000 then raise exception 'invalid review snapshot'; end if;
 if jobid is not null and (p_snapshot is null or p_approved or not exists(select 1 from public.spry_assessment_research_snapshots where id=p_snapshot and job_id=jobid and attempt=attemptno and draft_revision=rev and client_id=cid)) then raise exception 'draft snapshot mismatch'; end if;
 if p_snapshot is null then
  if jsonb_array_length(p_export->'evidence')<>0 then raise exception 'research snapshot required'; end if;
 elsif not exists(select 1 from public.spry_assessment_research_snapshots s where s.id=p_snapshot and s.client_id=cid and ((jobid is not null and s.draft_revision=rev) or (jobid is null and s.draft_revision=rev-1) or exists(select 1 from public.spry_assessment_publications x where x.client_id=cid and x.research_snapshot_id=s.id)) and jsonb_array_length(s.source_records)=jsonb_array_length(p_export->'evidence') and not exists(select 1 from jsonb_array_elements(s.source_records) with ordinality as raw(record,n) join jsonb_array_elements(p_export->'evidence') with ordinality as projected(record,n) using(n) where raw.record->>'product' is distinct from projected.record->>'product' or raw.record->>'source_url' is distinct from projected.record->>'source_url' or raw.record->>'evidence_hash' is distinct from projected.record->>'evidence_hash' or raw.record->>'checked_at' is distinct from projected.record->>'checked_at'))
 then raise exception 'research evidence mismatch'; end if;
 receipt:=public.spry_record_assessment_review(p_id,p_report_sha256,p_proposal_sha256,p_approved,p_verdict);
 if receipt is distinct from p_id then raise exception 'review receipt rejected'; end if;
 insert into public.spry_publication_review_bindings(review_id,snapshot_id,export_json) values(p_id,p_snapshot,p_export) on conflict(review_id) do nothing;
 if not exists(select 1 from public.spry_publication_review_bindings where review_id=p_id and snapshot_id is not distinct from p_snapshot and export_json=p_export)
 then raise exception 'review snapshot conflict'; end if;
 return receipt;
end $$;
create or replace function public.spry_guard_publication_binding() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.spry_publication_review_bindings b join public.spry_assessment_reviews v on v.id=b.review_id where b.review_id=new.review_id and v.client_id=new.client_id and (v.purpose='publication_review' or (v.purpose in ('draft_review','repair_review') and new.proposal='' and exists(select 1 from public.spry_ai_reservations r join public.spry_automation_jobs j on j.id=r.assessment_job_id join public.spry_assessments a on a.client_id=v.client_id where r.id=v.id and j.state='done' and j.attempts=r.assessment_attempt and a.revision=v.assessment_revision+2 and a.status='published' and a.report=new.report))) and v.verdict->>'verdict'='pass' and v.report_sha256=new.report_sha256 and b.snapshot_id is not distinct from new.research_snapshot_id and b.export_json=new.export_json)
 then raise exception 'exact reviewed publication snapshot required'; end if;
 return new;
end $$;
create function public.spry_finish_and_publish_assessment(p_job uuid,p_lease uuid,p_report text,p_review text,p_receipt uuid,p_snapshot uuid,p_export jsonb) returns text language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype; c public.spry_contacts%rowtype; a public.spry_assessments%rowtype; h text; outcome text;
begin
 select * into j from public.spry_automation_jobs where id=p_job for update;
 if not found or j.state<>'running' or j.lease_id is distinct from p_lease or p_lease is null or j.lease_until<=clock_timestamp() then return 'lease_lost'; end if;
 select * into c from public.spry_contacts where id=j.contact_id for update;
 select * into a from public.spry_assessments where client_id=c.client_id for update;
 h:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_report,'UTF8')),'hex');
 if not exists(select 1 from public.spry_assessment_reviews v join public.spry_ai_reservations r on r.id=v.id join public.spry_publication_review_bindings b on b.review_id=v.id join public.spry_assessment_research_snapshots s on s.id=b.snapshot_id where v.id=p_receipt and v.client_id=c.client_id and v.assessment_revision=j.draft_revision and v.purpose in ('draft_review','repair_review') and v.actor is null and not v.approved_proposal and v.verdict->>'verdict'='pass' and v.verdict->'findings'='[]'::jsonb and v.report_sha256=h and r.assessment_job_id=j.id and r.assessment_attempt=j.attempts and s.job_id=j.id and s.attempt=j.attempts and s.draft_revision=j.draft_revision and s.client_id=c.client_id and b.snapshot_id=p_snapshot and b.export_json=p_export and p_export->>'report_sha256'=h) then
 return public.spry_finish_assessment_job(p_job,p_lease,'failed','PUBLICATION_BINDING_MISSING','','','[]'::jsonb); end if;
 if a.status='published' or exists(select 1 from public.spry_assessment_publications where client_id=c.client_id) or exists(select 1 from public.spry_orders where contact_id=c.id and kind='implementation' and status in ('pending','paid')) then
 return public.spry_finish_assessment_job(p_job,p_lease,'failed','PUBLICATION_CONFLICT','','','[]'::jsonb); end if;
 outcome:=public.spry_finish_assessment_job(p_job,p_lease,'done','',p_report,p_review,'[]'::jsonb);
 if outcome<>'done' then return outcome; end if;
 update public.spry_assessments set report=p_report,proposal='',proposal_approved=false,status='published',revision=revision+1,updated_at=now() where client_id=c.client_id;
 insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,research_snapshot_id,review_id) values(c.client_id,p_report,'',h,p_export,p_snapshot,p_receipt);
 update public.spry_contacts set stage='blueprint_delivered',updated_at=now() where id=c.id;
 update public.spry_automation_jobs set receipt='Independently reviewed Blueprint published' where id=j.id;
 insert into public.spry_funnel_audit(action,target) values('report_publish',c.client_id);
 return 'done';
end $$;
revoke all on function public.spry_finish_and_publish_assessment(uuid,uuid,text,text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.spry_finish_and_publish_assessment(uuid,uuid,text,text,uuid,uuid,jsonb) to service_role;
commit;
