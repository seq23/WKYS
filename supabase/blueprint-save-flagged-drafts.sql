-- Save flagged Blueprint drafts (REVIEW_UNRESOLVED) privately for founder review instead of discarding them.
-- Apply after blueprint-richer-limits.sql and p1-4a-founder-editorial.sql.
-- Additive and re-runnable: replaces four functions, changes no tables, rows, constraints or grants.
-- Customer safety invariant: a REVIEW_UNRESOLVED draft NEVER sets status='published', NEVER writes spry_assessments.report,
-- NEVER inserts spry_assessment_publications, and stores any spry_blueprint_revisions row with state='needs_qa' and
-- review_id=null so auto-publish, approve, and release all refuse it until independent QA passes and the founder releases.
begin;

create or replace function public.spry_finish_assessment_job(p_job uuid,p_lease uuid,p_outcome text,p_code text,p_report text,p_review text,p_findings jsonb) returns text language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;c public.spry_contacts%rowtype;a public.spry_assessments%rowtype;v text;code text;eligible boolean;verdict jsonb;flagged boolean:=false;h text;snap_id uuid;exp_json jsonb;cur_rev integer;cur_state text;begin
 if p_outcome is null or p_outcome not in ('done','retry','failed','skipped','expired') or p_code is null or p_code !~ '^[A-Z0-9_]{0,64}$' or p_findings is null or jsonb_typeof(p_findings)<>'array' then raise exception 'invalid assessment receipt';end if;
 if jsonb_array_length(p_findings)>12 or octet_length(p_findings::text)>16000 then raise exception 'invalid assessment findings';end if;
 select * into j from public.spry_automation_jobs where id=p_job for update;
 if not found or j.kind<>'assessment_draft' or j.dedupe_key not like 'draft-v2:%' or j.state<>'running' or p_lease is null or j.lease_id is distinct from p_lease or j.lease_until is null then return 'lease_lost';end if;
 if (p_outcome='expired' and j.lease_until>clock_timestamp()) or (p_outcome<>'expired' and j.lease_until<=clock_timestamp()) then return 'lease_lost';end if;
 select * into c from public.spry_contacts where id=j.contact_id for update;
 select * into a from public.spry_assessments where client_id=c.client_id for update;
 if p_outcome<>'expired' and j.lease_until<=clock_timestamp() then return 'lease_lost';end if;
 eligible:=found and j.dedupe_key='draft-v2:'||c.client_id::text and j.draft_revision=a.revision and a.status in ('submitted','review') and a.ai_consent_at is not null and c.stage<>'closed'
 and exists(select 1 from public.spry_clients where id=c.client_id and service_tier<>'suspended')
 and exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status='paid');
 v:=p_outcome;code:=p_code;
 if not coalesce(eligible,false) then v:='skipped';code:='INTAKE_OR_ELIGIBILITY_CHANGED';
 elsif v='done' then
  if not j.attempt_started or a.draft_status<>'running' or p_report is null or length(p_report) not between 100 and 340000 or p_review is null or length(p_review)>16000 then raise exception 'invalid completed assessment';end if;
  verdict:=p_review::jsonb;
  if verdict->>'verdict' is distinct from 'pass' or verdict->'findings' is distinct from '[]'::jsonb then raise exception 'passing review required';end if;
  update public.spry_assessments set draft=p_report,ai_review=p_review,status='review',draft_status='ready',draft_error='',revision=revision+1,updated_at=now() where client_id=a.client_id;
  update public.spry_contacts set stage='founder_review',updated_at=now() where id=c.id;
  insert into public.spry_funnel_audit(action,target) values('ai_draft',a.client_id);
 elsif v in ('retry','expired') then
  if (v='retry' and code<>'MODEL_TRANSIENT') or (v='expired' and code<>'LEASE_EXPIRED') then raise exception 'invalid automatic retry';end if;
  if j.attempts<3 and j.ai_calls<30 then v:='queued';else v:='failed';code:='RETRY_LIMIT_'||code;end if;
 end if;
 flagged:=(v='failed' and code='REVIEW_UNRESOLVED' and p_report is not null and length(p_report) between 100 and 340000 and p_review is not null and length(p_review) between 2 and 16000);
 if v in ('failed','skipped') and a.client_id is not null and a.revision=j.draft_revision and a.status in ('submitted','review') and (v='failed' or a.draft_status='running') then
  update public.spry_assessments set
   draft=case when flagged then p_report else draft end,
   ai_review=case when flagged then p_review else ai_review end,
   draft_status='failed',
   draft_error=case when v='failed' then 'Assessment generation stopped: '||code||'. Founder resolution required.' else 'Assessment generation stopped because eligibility changed.' end,
   revision=revision+1,updated_at=now()
  where client_id=a.client_id;
  if flagged and a.status<>'published' and not exists(select 1 from public.spry_assessment_publications where client_id=a.client_id) then
   h:=encode(sha256(convert_to(p_report,'UTF8')),'hex');
   select b.snapshot_id,b.export_json into snap_id,exp_json
   from public.spry_assessment_reviews rv
   join public.spry_ai_reservations x on x.id=rv.id
   join public.spry_publication_review_bindings b on b.review_id=rv.id
   where rv.client_id=a.client_id and rv.assessment_revision=j.draft_revision
    and rv.purpose in ('draft_review','repair_review') and rv.actor is null
    and rv.report_sha256=h and x.assessment_job_id=j.id and x.assessment_attempt=j.attempts
    and b.export_json->>'report_sha256'=h
   order by rv.created_at desc limit 1;
   if exp_json is not null then
    select cur.revision,r.state into cur_rev,cur_state
    from public.spry_blueprint_current cur
    join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
    where cur.client_id=a.client_id for update of cur;
    if not found then
     insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,source_job,report,report_sha256,export_json,export_sha256,research_snapshot_id,review_id,proposal,proposal_sha256,state,change_note)
     values(a.client_id,1,j.draft_revision,j.id,p_report,h,exp_json,encode(sha256(convert_to(exp_json::text,'UTF8')),'hex'),snap_id,null,'',encode(sha256(convert_to('','UTF8')),'hex'),'needs_qa','Flagged draft (REVIEW_UNRESOLVED) saved for founder review');
     insert into public.spry_blueprint_current(client_id,revision) values(a.client_id,1);
    elsif cur_state not in ('published','releasing') then
     insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,source_job,report,report_sha256,export_json,export_sha256,research_snapshot_id,review_id,proposal,proposal_sha256,state,change_note)
     values(a.client_id,cur_rev+1,j.draft_revision,j.id,p_report,h,exp_json,encode(sha256(convert_to(exp_json::text,'UTF8')),'hex'),snap_id,null,'',encode(sha256(convert_to('','UTF8')),'hex'),'needs_qa','Flagged draft (REVIEW_UNRESOLVED) saved for founder review');
     update public.spry_blueprint_current set revision=cur_rev+1,updated_at=now() where client_id=a.client_id;
    end if;
   end if;
  end if;
 end if;
 update public.spry_automation_jobs set state=v,error_code=code,
  receipt=case when v='done' then 'Draft saved for founder review' when flagged then 'Flagged draft saved for founder review (REVIEW_UNRESOLVED)' else '' end,
  available_at=case when v='queued' then clock_timestamp()+case when j.attempts=1 then interval '2 minutes' else interval '10 minutes' end else available_at end,
  lease_id=null,lease_until=null,attempt_started=false,updated_at=now(),
  attempt_history=attempt_history||jsonb_build_array(jsonb_build_object('attempt',j.attempts,'state',v,'code',code,'at',clock_timestamp(),'findings',p_findings)) where id=j.id;
 return v;
end $$;

-- Allow a subsequent QA-passed job to advance past an unedited automated flagged draft (state='needs_qa', actor is null,
-- review_id is null), while still refusing to overwrite any founder-edited, QA-passed, held, approved or published revision.
create or replace function public.spry_finish_and_publish_assessment(p_job uuid,p_lease uuid,p_report text,p_review text,p_receipt uuid,p_snapshot uuid,p_export jsonb)
returns text language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;c public.spry_contacts%rowtype;a public.spry_assessments%rowtype;h text;outcome text;cur_rev integer;cur_state text;cur_actor uuid;cur_review uuid;next_rev integer;begin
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
 select cur.revision,r.state,r.actor,r.review_id into cur_rev,cur_state,cur_actor,cur_review
 from public.spry_blueprint_current cur
 join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
 where cur.client_id=c.client_id for update of cur;
 if a.status='published' or exists(select 1 from public.spry_assessment_publications where client_id=c.client_id)
 or (found and not (cur_state='needs_qa' and cur_actor is null and cur_review is null)) then
 return public.spry_finish_assessment_job(p_job,p_lease,'failed','PUBLICATION_CONFLICT','','','[]'::jsonb);end if;
 outcome:=public.spry_finish_assessment_job(p_job,p_lease,'done','',p_report,p_review,'[]'::jsonb);
 if outcome<>'done' then return outcome;end if;
 next_rev:=coalesce(cur_rev,0)+1;
 insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,source_job,report,report_sha256,export_json,export_sha256,research_snapshot_id,review_id,proposal,proposal_sha256,state,change_note)
 values(c.client_id,next_rev,j.draft_revision,j.id,p_report,h,p_export,encode(sha256(convert_to(p_export::text,'UTF8')),'hex'),p_snapshot,p_receipt,'',encode(sha256(convert_to('','UTF8')),'hex'),'ready_for_founder_review','Original independent AI-reviewed draft');
 insert into public.spry_blueprint_current(client_id,revision) values(c.client_id,next_rev)
 on conflict(client_id) do update set revision=excluded.revision,updated_at=now();
 if public.spry_blueprint_auto_publish(c.client_id,next_rev) then
 update public.spry_automation_jobs set receipt='Owner-policy automatic release: exact QA-passed Blueprint published' where id=j.id;
 else
 update public.spry_automation_jobs set receipt='Private Blueprint candidate awaiting editorial release' where id=j.id;
 end if;
 return 'done';
end $$;

create or replace function public.spry_blueprint_queue() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v jsonb;begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select coalesce(jsonb_agg(jsonb_build_object('client_id',r.client_id,'revision',r.revision,'state',r.state,
 'created_at',r.created_at,'scope',a.answers->>'automation_scope','buyer',a.answers->>'buyer_family',
 'name',c.name,'report_sha256',r.report_sha256,'review_id',r.review_id,'proposal_review_id',r.proposal_review_id,
 'qa_status',case when r.review_id is null then 'NEEDS_QA' else 'PASS_RECEIPT' end,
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
 select jsonb_build_object('client_id',r.client_id,'revision',r.revision,'assessment_revision',r.assessment_revision,
 'report',r.report,'export_json',r.export_json,'research_snapshot_id',r.research_snapshot_id,
 'review_id',r.review_id,'proposal_review_id',r.proposal_review_id,'proposal',r.proposal,'state',r.state,'change_note',r.change_note,
 'ai_review',a.ai_review,
 'qa_findings',coalesce(
  (select q.verdict->'findings' from public.spry_assessment_reviews q where q.id=r.review_id),
  (select q.verdict->'findings' from public.spry_assessment_reviews q where q.client_id=r.client_id and q.report_sha256=r.report_sha256 order by q.created_at desc limit 1),
  '[]'::jsonb),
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

revoke all on function public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb),public.spry_finish_and_publish_assessment(uuid,uuid,text,text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb),public.spry_finish_and_publish_assessment(uuid,uuid,text,text,uuid,uuid,jsonb) to service_role;
revoke all on function public.spry_blueprint_queue(),public.spry_blueprint_get(uuid) from public,anon,authenticated;
grant execute on function public.spry_blueprint_queue(),public.spry_blueprint_get(uuid) to authenticated;
commit;
