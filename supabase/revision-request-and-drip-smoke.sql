-- Rollback-only PostgreSQL regression for revision-request-and-drip.sql. No provider calls, no real email, no real payments.
-- Part 1: the revision box write path (window, used, cap, forged callers) and the founder alert row.
-- Part 2: which buyers are eligible for which scheduled email on which Central day, and the one-email-a-day rule.
begin;
update public.spry_retention_policy set files_cutover_at=now()-interval '60 days';
update public.spry_launch_settings set started_at=now()-interval '90 days' where id;
set local session_replication_role=replica;
-- days = whole Central days since delivery (noon Central), so the fixtures do not depend on the hour the test runs.
create temp table fx(k text primary key,id uuid,days int) on commit drop;
insert into fx values('V0','a9000000-0000-4000-8000-000000000000',0),('V1','a9000000-0000-4000-8000-000000000001',1),('V2','a9000000-0000-4000-8000-000000000002',2),
 ('V3','a9000000-0000-4000-8000-000000000003',3),('V4','a9000000-0000-4000-8000-000000000004',4),('V5','a9000000-0000-4000-8000-000000000005',5),
 ('V6','a9000000-0000-4000-8000-000000000006',6),('V8','a9000000-0000-4000-8000-000000000008',8),('V9','a9000000-0000-4000-8000-000000000009',9),
 ('V11','a9000000-0000-4000-8000-000000000011',11),('V12','a9000000-0000-4000-8000-000000000012',12),('V13','a9000000-0000-4000-8000-000000000013',13),
 ('V15','a9000000-0000-4000-8000-000000000015',15),
 ('D8','a9000000-0000-4000-8000-0000000000d8',8),   -- downloaded, day 8: still gets the scheduled email
 ('D4','a9000000-0000-4000-8000-0000000000d4',4),   -- downloaded, day 4: no reminder
 ('H3','a9000000-0000-4000-8000-0000000000e3',3),   -- legal hold, day 3
 ('O3','a9000000-0000-4000-8000-0000000000f3',3),   -- opted out, day 3
 ('U3','a9000000-0000-4000-8000-0000000000c3',3),   -- unpaid order, day 3
 ('E3','a9000000-0000-4000-8000-0000000000b3',3),   -- earlier terms (first delivery before the cutover), day 3
 ('X3','a9000000-0000-4000-8000-0000000000a3',3);   -- files already deleted, day 3
insert into auth.users(id,email) values('a9000000-0000-4000-8000-0000000000aa','test-revdrip-owner@example.invalid'),('a9000000-0000-4000-8000-0000000000ab','test-revdrip-other@example.invalid');
insert into public.spry_clients(id,name,retention_hold) select id,'TEST revision drip '||k,k='H3' from fx;
insert into public.spry_assessments(client_id,answers,status,report,updated_at) select id,'{"x":"TEST answer"}','published','TEST delivered Blueprint',now() from fx;
insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,owner_notes,published_at,files_deleted_at)
 select id,'TEST delivered Blueprint','TEST proposal',repeat('a',64),'{"t":"TEST"}','TEST note',
  ((timezone('America/Chicago',now())::date-days)+time '12:00') at time zone 'America/Chicago',case when k='X3' then now() end from fx;
insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,report,report_sha256,export_json,export_sha256,proposal,proposal_sha256,state,change_note)
 select id,1,1,repeat('TEST content ',20),repeat('a',64),'{"t":"TEST"}',repeat('b',64),'TEST proposal',repeat('c',64),'published','TEST note' from fx;
insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,published_at,owner_notes)
 select id,1,'TEST delivered Blueprint',repeat('a',64),'{"t":"TEST"}','TEST proposal',gen_random_uuid(),
  case when k='E3' then now()-interval '70 days' else ((timezone('America/Chicago',now())::date-days)+time '12:00') at time zone 'America/Chicago' end,'TEST note' from fx;
insert into public.spry_download_receipts(client_id,first_at,latest_at) select id,now()-interval '1 hour',now()-interval '1 hour' from fx where k in ('D8','D4');
insert into public.spry_contacts(id,client_id,email,name,source,service_email_opt_out)
 select ('a9000000-0000-4000-8000-0000000001'||substr(id::text,35,2))::uuid,id,'test-'||lower(k)||'@example.invalid','TEST '||k,'test',k='O3' from fx;
insert into public.spry_orders(id,contact_id,kind,amount,status,paid_at)
 select ('a9000000-0000-4000-8000-0000000002'||substr(c.id::text,35,2))::uuid,c.id,'assessment',150000,'paid',now()-interval '40 days'
 from public.spry_contacts c join fx on fx.id=c.client_id where fx.k<>'U3';
insert into public.spry_memberships(client_id,user_id) values('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000aa'),('a9000000-0000-4000-8000-000000000002','a9000000-0000-4000-8000-0000000000aa'),
 ('a9000000-0000-4000-8000-000000000003','a9000000-0000-4000-8000-0000000000aa'),('a9000000-0000-4000-8000-000000000004','a9000000-0000-4000-8000-0000000000aa'),('a9000000-0000-4000-8000-000000000015','a9000000-0000-4000-8000-0000000000aa');
set local session_replication_role=origin;
grant select on fx to service_role;
set local role service_role;

-- Part 1. V1 (delivered yesterday, inside the 7 days): the box writes one request and one founder alert.
do $$ declare r jsonb;rid uuid;n int;m text; begin
 r:=public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000aa','Quick Win #1','The tool named in step 2 does not exist.','Use the tool I listed in my intake.');
 if r->>'ok'<>'true' then raise exception 'a valid request was refused: %',r;end if;
 rid:=(r->>'id')::uuid;
 select message into m from public.spry_portal_requests where id=rid;
 if m is distinct from E'Part of the Blueprint: Quick Win #1\nWhat is wrong: The tool named in step 2 does not exist.\nWhat it should say or do instead: Use the tool I listed in my intake.' then raise exception 'message wrong: %',m;end if;
 if (select subject from public.spry_portal_requests where id=rid)<>'Free revision request' then raise exception 'subject wrong';end if;
 select count(*) into n from public.spry_wl_notifications where event_key='blueprint-urgent:revision-request:'||rid::text and category='blueprint_urgent' and target=rid and state='queued';
 if n<>1 then raise exception 'founder alert not queued exactly once: %',n;end if;
 -- Optional field left empty is stored as "(not given)", never as blank.
 r:=public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000aa','Somewhere else','Ten or more characters of trouble.','');
 if r->>'ok'<>'true' or (select message from public.spry_portal_requests where id=(r->>'id')::uuid) not like '%(not given)' then raise exception 'empty instead wrong: %',r;end if;
 -- Forged callers and bad input: refused, nothing stored.
 select count(*) into n from public.spry_portal_requests where client_id='a9000000-0000-4000-8000-000000000001';
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000ab','x','Ten or more characters of trouble.','')->>'reason'<>'forbidden' then raise exception 'a non-member was accepted';end if;
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001',null,'x','Ten or more characters of trouble.','')->>'reason'<>'forbidden' then raise exception 'a null user was accepted';end if;
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000002','a9000000-0000-4000-8000-0000000000ab','x','Ten or more characters of trouble.','')->>'reason'<>'forbidden' then raise exception 'a stranger reached another client';end if;
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000aa','x','too short','')->>'reason'<>'invalid' then raise exception '9 characters accepted';end if;
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000aa','x',repeat('a',2001),'')->>'reason'<>'invalid' then raise exception '2001 characters accepted';end if;
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000aa','x','Ten or more characters of trouble.',repeat('a',701))->>'reason'<>'invalid' then raise exception 'long instead accepted';end if;
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000aa',repeat('p',81),'Ten or more characters of trouble.','')->>'reason'<>'invalid' then raise exception 'long part accepted';end if;
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000aa','x','Ten or more '||chr(7)||' characters of trouble.','')->>'reason'<>'invalid' then raise exception 'control character accepted';end if;
 if (select count(*) from public.spry_portal_requests where client_id='a9000000-0000-4000-8000-000000000001')<>n then raise exception 'a refused request was stored';end if;
 -- The boundary sizes are accepted: 10 and 2000 characters, 700 for the second box.
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000aa',repeat('p',80),repeat('a',10),repeat('i',700))->>'ok'<>'true' then raise exception 'boundary 10/700 refused';end if;
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000aa',repeat('p',80),repeat('a',2000),repeat('i',700))->>'ok'<>'true' then raise exception 'maximum size refused';end if;
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000aa','x','Ten or more characters of trouble.','')->>'ok'<>'true' then raise exception 'fifth request refused';end if;
 -- The cap: 5 requests per client, then refused.
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-0000000000aa','x','Ten or more characters of trouble.','')->>'reason'<>'too_many' then raise exception 'cap of 5 not enforced';end if;
 -- The founder list: newest first, every request inside the window.
 r:=public.spry_founder_revision_requests('a9000000-0000-4000-8000-000000000001');
 if jsonb_array_length(r->'requests')<>5 or r->'requests'->0->>'inside_window'<>'true' or r->>'revision_used'<>'false' then raise exception 'founder list wrong: %',r;end if;
end $$;
reset role;
-- Part 1b (as the owner of the fixture): a delivery 8 days ago is closed, a used revision is refused, a missing delivery is refused.
insert into public.spry_memberships(client_id,user_id) values('a9000000-0000-4000-8000-000000000008','a9000000-0000-4000-8000-0000000000aa'),('a9000000-0000-4000-8000-000000000006','a9000000-0000-4000-8000-0000000000aa'),('a9000000-0000-4000-8000-0000000000b3','a9000000-0000-4000-8000-0000000000aa');
insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,report,report_sha256,export_json,export_sha256,proposal,proposal_sha256,state,change_note)
 values('a9000000-0000-4000-8000-000000000006',2,1,repeat('TEST content ',20),repeat('a',64),'{"t":"TEST"}',repeat('b',64),'TEST proposal',repeat('c',64),'needs_qa','Client revision requested: TEST');
set local role service_role;
do $$ declare r jsonb; begin
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000008','a9000000-0000-4000-8000-0000000000aa','x','Ten or more characters of trouble.','')->>'reason'<>'closed' then raise exception 'a request after day 7 was accepted';end if;
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-000000000006','a9000000-0000-4000-8000-0000000000aa','x','Ten or more characters of trouble.','')->>'reason'<>'used' then raise exception 'a request after the revision was used was accepted';end if;
 if public.spry_submit_revision_request('a9000000-0000-4000-8000-0000000000b3','a9000000-0000-4000-8000-0000000000aa','x','Ten or more characters of trouble.','')->>'reason'<>'closed' then raise exception 'an earlier-terms order was accepted';end if;
 if (select count(*) from public.spry_wl_notifications where event_key like 'blueprint-urgent:revision-request:%' and target in (select id from public.spry_portal_requests where client_id in ('a9000000-0000-4000-8000-000000000008','a9000000-0000-4000-8000-000000000006','a9000000-0000-4000-8000-0000000000b3')))<>0 then raise exception 'a refused request queued an alert';end if;
 -- The founder list says outside / used for those.
 r:=public.spry_founder_revision_requests('a9000000-0000-4000-8000-000000000006');
 if r->>'revision_used'<>'true' then raise exception 'used not shown: %',r;end if;
end $$;
reset role;
-- The alert details: only the claimed, leased row of this kind is readable; any other id or lease reads nothing.
do $$ declare nid uuid;lse uuid:=gen_random_uuid();d jsonb; begin
 select id into nid from public.spry_wl_notifications where event_key like 'blueprint-urgent:revision-request:%' order by created_at limit 1;
 if public.spry_revision_request_details(nid,lse) is not null then raise exception 'details read without a claim';end if;
 update public.spry_wl_notifications set state='running',lease=lse where id=nid;
 d:=public.spry_revision_request_details(nid,lse);
 if d->>'event'<>'revision-request' or d->>'message' not like 'Part of the Blueprint:%' or d->>'revision_until' is null then raise exception 'details wrong: %',d;end if;
 if public.spry_revision_request_details(nid,gen_random_uuid()) is not null then raise exception 'details read with a wrong lease';end if;
 update public.spry_wl_notifications set category='other' where id=nid;
 if public.spry_revision_request_details(nid,lse) is not null then raise exception 'details read for another category';end if;
end $$;
do $$ begin if has_function_privilege('authenticated','public.spry_submit_revision_request(uuid,uuid,text,text,text)','execute') or has_function_privilege('anon','public.spry_founder_revision_requests(uuid)','execute') or has_function_privilege('authenticated','public.spry_revision_request_details(uuid,uuid)','execute') then raise exception 'a browser role can run the revision functions';end if;end $$;

-- Part 2. Today's eligible set, by fixture.
set local role service_role;
do $$ declare got text[]; begin
 select array_agg(f.k||'/'||e.kind order by f.k,e.kind) into got from public.spry_lifecycle_eligible e
  join public.spry_contacts c on c.id=e.contact_id join fx f on f.id=c.client_id
  where e.kind in ('files_reminder_daily','delivery_drip_day3','delivery_drip_day8','delivery_drip_days_left_3','delivery_drip_days_left_2','delivery_drip_last_day');
 -- V0 delivered today, V15 past 14 days, V5 the day-5 momentum check's day, V6 revision in progress, D4 downloaded, H3 hold,
 -- O3 opted out, U3 unpaid, E3 earlier terms, X3 files deleted: none. Days 3 and 8 and the last three days: the scheduled
 -- email and NOT the reminder (D8 downloaded still gets its scheduled email). Every other day: the reminder.
 if got is distinct from array['D8/delivery_drip_day8','V1/files_reminder_daily','V11/delivery_drip_days_left_3','V12/delivery_drip_days_left_2',
   'V13/delivery_drip_last_day','V2/files_reminder_daily','V3/delivery_drip_day3','V4/files_reminder_daily','V8/delivery_drip_day8','V9/files_reminder_daily'] then raise exception 'eligible set wrong: %',got; end if;
 if exists(select 1 from public.spry_lifecycle_eligible e join public.spry_contacts c on c.id=e.contact_id join fx f on f.id=c.client_id where f.k in ('V3','V8','V11','V12','V13','V5') and e.kind='files_reminder_daily') then raise exception 'two emails on one day'; end if;
 -- A revised delivery restarts the dates: the key carries the delivery time.
 if not exists(select 1 from public.spry_lifecycle_eligible e join public.spry_contacts c on c.id=e.contact_id join fx f on f.id=c.client_id where f.k='V3' and e.kind='delivery_drip_day3' and e.dedupe_key like '%:'||extract(epoch from (select published_at from public.spry_assessment_publications where client_id=f.id))::bigint::text) then raise exception 'drip key does not carry the delivery time'; end if;
end $$;
reset role;
do $$ begin if has_table_privilege('authenticated','public.spry_delivery_drip_eligible','select') or has_table_privilege('anon','public.spry_delivery_drip_eligible','select') then raise exception 'privileges too wide'; end if; end $$;
rollback;
