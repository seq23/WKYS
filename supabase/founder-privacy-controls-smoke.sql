begin;
-- Rollback smoke test for founder-privacy-controls.sql.
-- Proves:
--   1. retention_hold = true prevents scheduled 90-day spry_purge_intake from deleting that client's intake.
--   2. Open Stripe dispute blocks both scheduled sweep and spry_delete_delivered_blueprint (Litigation Hold).
--   3. Normal spry_delete_delivered_blueprint erases deliverable text & intake while preserving
--      report_sha256, published_at, and billing records, and logs an audit event.
--   4. anon and authenticated cannot execute spry_delete_delivered_blueprint or spry_purge_intake.
set local session_replication_role=replica;

insert into public.spry_clients(id,name,retention_hold,retention_hold_reason,retention_hold_at) values
 ('e0000000-0000-4000-8000-000000000001','TEST privacy Hold',true,'Customer requested 6-month save window',now()),
 ('e0000000-0000-4000-8000-000000000002','TEST privacy Dispute',false,null,null),
 ('e0000000-0000-4000-8000-000000000003','TEST privacy Delete',false,null,null);

insert into public.spry_contacts(id,client_id,email,name,source) values
 ('e1000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000001','privacy-hold@example.com','TEST Hold','test'),
 ('e1000000-0000-4000-8000-000000000002','e0000000-0000-4000-8000-000000000002','privacy-dispute@example.com','TEST Dispute','test'),
 ('e1000000-0000-4000-8000-000000000003','e0000000-0000-4000-8000-000000000003','privacy-delete@example.com','TEST Delete','test');

insert into public.spry_orders(id,contact_id,kind,amount,status,paid_at) values
 ('e2000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000002','assessment',150000,'paid',now()-interval '110 days'),
 ('e2000000-0000-4000-8000-000000000003','e1000000-0000-4000-8000-000000000003','assessment',150000,'paid',now()-interval '15 days');

insert into public.spry_financial_observations(order_id,intent_id,collected_cents,refunded_cents,dispute_state,currency) values
 ('e2000000-0000-4000-8000-000000000002','pi_test_dispute_002',150000,0,'open','usd'),
 ('e2000000-0000-4000-8000-000000000003','pi_test_clean_003',150000,0,'none','usd');

insert into public.spry_assessments(client_id,answers,status,ai_consent_at,draft,ai_review,report,proposal) values
 ('e0000000-0000-4000-8000-000000000001','{"workflows":"TEST held workflow"}','published',now()-interval '130 days','TEST draft 1','TEST rev 1','TEST delivered 1','TEST proposal 1'),
 ('e0000000-0000-4000-8000-000000000002','{"workflows":"TEST disputed workflow"}','published',now()-interval '120 days','TEST draft 2','TEST rev 2','TEST delivered 2','TEST proposal 2'),
 ('e0000000-0000-4000-8000-000000000003','{"workflows":"TEST delete workflow"}','published',now()-interval '12 days','TEST draft 3','TEST rev 3','TEST delivered 3','TEST proposal 3');

insert into public.spry_assessment_publications(client_id,report,proposal,published_at,report_sha256,export_json,owner_notes) values
 ('e0000000-0000-4000-8000-000000000001','TEST delivered 1','TEST proposal 1',now()-interval '120 days',repeat('1',64),'{"version":1,"sections":{}}','Founder note 1'),
 ('e0000000-0000-4000-8000-000000000002','TEST delivered 2','TEST proposal 2',now()-interval '100 days',repeat('2',64),'{"version":1,"sections":{}}','Founder note 2'),
 ('e0000000-0000-4000-8000-000000000003','TEST delivered 3','TEST proposal 3',now()-interval '10 days',repeat('3',64),'{"version":1,"sections":{}}','Founder note 3');

set local session_replication_role=origin;

-- 1. Scheduled 90-day sweep skips both retention_hold=true and open dispute ('waiting' >= 2, neither erased)
do $$
declare x jsonb:=public.spry_purge_intake(null,true);
begin
 if (x->>'waiting')::int < 2 then
  raise exception 'Expected hold and dispute clients in waiting, got: %', x;
 end if;
 if (select answers from public.spry_assessments where client_id='e0000000-0000-4000-8000-000000000001')='{}'::jsonb then
  raise exception 'Held client intake erased';
 end if;
 if (select answers from public.spry_assessments where client_id='e0000000-0000-4000-8000-000000000002')='{}'::jsonb then
  raise exception 'Disputed client intake erased';
 end if;
end $$;

-- Real scheduled sweep also skips both
do $$
declare x jsonb:=public.spry_purge_intake(null,false);
begin
 if (select intake_purged_at from public.spry_assessments where client_id='e0000000-0000-4000-8000-000000000001') is not null then
  raise exception 'retention_hold=true did not block scheduled 90-day purge';
 end if;
 if (select intake_purged_at from public.spry_assessments where client_id='e0000000-0000-4000-8000-000000000002') is not null then
  raise exception 'Open dispute did not block scheduled 90-day purge';
 end if;
end $$;

-- 2. Open Stripe dispute blocks spry_delete_delivered_blueprint (Litigation Hold)
do $$
begin
 perform public.spry_delete_delivered_blueprint('e0000000-0000-4000-8000-000000000002','Customer requested deletion',null);
 raise exception 'Litigation Hold did not block Blueprint deletion';
exception when others then
 if sqlerrm not like '%Litigation Hold%' then raise; end if;
end $$;

-- 3. Normal spry_delete_delivered_blueprint erases deliverable text while preserving report_sha256 & published_at
do $$
declare
 orig_pub timestamptz:=(select published_at from public.spry_assessment_publications where client_id='e0000000-0000-4000-8000-000000000003');
 res jsonb;
 pub public.spry_assessment_publications%rowtype;
 a public.spry_assessments%rowtype;
begin
 res:=public.spry_delete_delivered_blueprint('e0000000-0000-4000-8000-000000000003','Customer emailed deletion request',null);
 if (res->>'deleted')::boolean is not true or (res->>'preserved_legal_receipt')::boolean is not true then
  raise exception 'Unexpected delete result: %', res;
 end if;
 select * into pub from public.spry_assessment_publications where client_id='e0000000-0000-4000-8000-000000000003';
 if pub.report<>'[Deleted at customer request]' or pub.export_json is not null or pub.owner_notes is not null or pub.proposal<>'' then
  raise exception 'Delivered Blueprint fields not erased cleanly';
 end if;
 if pub.report_sha256<>repeat('3',64) or pub.published_at is distinct from orig_pub then
  raise exception 'Legal receipt fields (report_sha256 / published_at) were not preserved';
 end if;
 select * into a from public.spry_assessments where client_id='e0000000-0000-4000-8000-000000000003';
 if a.answers<>'{}'::jsonb or a.draft<>'' or a.ai_review<>'' or a.intake_purged_at is null then
  raise exception 'Intake and working copies were not purged with Blueprint deletion';
 end if;
 if not exists(select 1 from public.spry_orders where id='e2000000-0000-4000-8000-000000000003' and status='paid') then
  raise exception 'Paid billing order was not preserved';
 end if;
 if not exists(select 1 from public.spry_privacy_deletion_events where client_id='e0000000-0000-4000-8000-000000000003' and action='delete_blueprint' and preserved_legal_receipt=true) then
  raise exception 'Privacy deletion audit event was not logged';
 end if;
end $$;

-- 4. Browser roles cannot execute privacy erasure functions
do $$
begin
 if has_function_privilege('anon','public.spry_delete_delivered_blueprint(uuid,text,uuid)','execute')
 or has_function_privilege('authenticated','public.spry_delete_delivered_blueprint(uuid,text,uuid)','execute')
 or has_function_privilege('anon','public.spry_purge_intake(uuid,boolean)','execute')
 or has_function_privilege('authenticated','public.spry_purge_intake(uuid,boolean)','execute') then
  raise exception 'Privacy deletion functions callable by browser roles';
 end if;
end $$;

rollback;
