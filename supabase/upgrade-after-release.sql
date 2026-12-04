-- Owner release issues the reviewed proposal (additive, re-runnable; no table, row or grant changes).
-- Bug (found 4 Dec 2026): spry_blueprint_release always published with proposal_approved=false, so
-- spry_upgrade_order ('proposal changed'), spry_implementation_signature_ready and the paid-upgrade branch of
-- payment application all refused every released Blueprint: the $8,500 credited upgrade could never be bought.
-- Fix: release passes the bound report review's approved_proposal flag (the founder QA records it true when the
-- revision carries a proposal) and refuses an issued proposal without an approved, independent proposal review.
-- The published history keeps the proposal actually published instead of ''.
begin;
create or replace function public.spry_blueprint_release(p_client uuid,p_revision integer)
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
 -- An issued proposal needs a non-empty proposal and BOTH independent reviews recorded for an issued proposal.
 if v.purpose='publication_review' and v.approved_proposal and (pg_catalog.btrim(r.proposal)='' or r.proposal_review_id is null
 or not exists(select 1 from public.spry_assessment_reviews q where q.id=r.proposal_review_id and q.approved_proposal)) then
  raise exception 'issued proposal requires approved proposal review';end if;
 update public.spry_blueprint_revisions set state='releasing' where client_id=p_client and revision=p_revision;
 if a.status='published' then
  -- Explicit published correction only: preserve the previous customer artifact before changing it.
  if v.purpose<>'publication_review' or not exists(select 1 from public.spry_blueprint_publication_history where client_id=p_client) then
   raise exception 'correction requires fresh independent publication review and preserved history';end if;
  perform public.spry_publish_assessment_v2(p_client,a.revision,r.report,r.proposal,v.approved_proposal,auth.uid(),r.review_id,r.research_snapshot_id,r.export_json);
 elsif v.purpose='publication_review' then
  perform public.spry_publish_assessment_v2(p_client,a.revision,r.report,r.proposal,v.approved_proposal,auth.uid(),r.review_id,r.research_snapshot_id,r.export_json);
 else
  if v.purpose not in ('draft_review','repair_review') or r.proposal<>'' then raise exception 'unsupported review receipt';end if;
  update public.spry_assessments set report=r.report,proposal='',proposal_approved=false,status='published',revision=revision+1,updated_at=now() where client_id=p_client;
  insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,research_snapshot_id,review_id)
  values(p_client,r.report,'',r.report_sha256,r.export_json,r.research_snapshot_id,r.review_id);
  update public.spry_contacts set stage='blueprint_delivered',updated_at=now() where id=c.id;
  insert into public.spry_funnel_audit(actor,action,target) values(auth.uid(),'report_publish',p_client);
 end if;
 insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,research_snapshot_id,published_at,actor)
 select p_client,p_revision,r.report,r.report_sha256,r.export_json,x.proposal,r.review_id,r.research_snapshot_id,x.published_at,auth.uid()
 from public.spry_assessment_publications x where x.client_id=p_client on conflict(client_id,revision) do nothing;
 update public.spry_blueprint_revisions set state='published' where client_id=p_client and revision=p_revision;
 insert into public.spry_blueprint_editorial_events(client_id,revision,action,actor,reason,policy_version,report_sha256)
 values(p_client,p_revision,'release',auth.uid(),'Published approved exact Blueprint revision',p.version,r.report_sha256);
 return true;
end $$;
commit;
