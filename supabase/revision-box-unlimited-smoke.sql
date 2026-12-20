-- Rollback-only PostgreSQL regression for revision-box-unlimited.sql. No provider calls, no real email, no real payments.
-- Several problems in one send, no lifetime cap, a flood guard, open after the window and after the free revision,
-- forged callers refused, and the founder list (every request, since_delivery).
begin;
update public.spry_retention_policy set files_cutover_at=now()-interval '60 days';
set local session_replication_role=replica;
create temp table fx(k text primary key,id uuid,days int) on commit drop;
insert into fx values('V1','a9100000-0000-4000-8000-000000000001',1),('V8','a9100000-0000-4000-8000-000000000008',8),
 ('U2','a9100000-0000-4000-8000-0000000000c2',2),('E3','a9100000-0000-4000-8000-0000000000e3',3);
insert into auth.users(id,email) values('a9100000-0000-4000-8000-0000000000aa','test-revbox-owner@example.invalid'),('a9100000-0000-4000-8000-0000000000ab','test-revbox-other@example.invalid');
insert into public.spry_clients(id,name) select id,'TEST revision box '||k from fx;
insert into public.spry_assessments(client_id,answers,status,report,updated_at) select id,'{"x":"TEST answer"}','published','TEST delivered Blueprint',now() from fx;
insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,owner_notes,published_at)
 select id,'TEST delivered Blueprint','TEST proposal',repeat('a',64),'{"t":"TEST"}','TEST note',now()-make_interval(days=>days) from fx;
insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,report,report_sha256,export_json,export_sha256,proposal,proposal_sha256,state,change_note)
 select id,1,1,repeat('TEST content ',20),repeat('a',64),'{"t":"TEST"}',repeat('b',64),'TEST proposal',repeat('c',64),'published',
  case when k='U2' then 'Client revision requested: TEST' else 'TEST note' end from fx;
insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,published_at,owner_notes)
 select id,1,'TEST delivered Blueprint',repeat('a',64),'{"t":"TEST"}','TEST proposal',gen_random_uuid(),
  case when k='E3' then now()-interval '70 days' else now()-make_interval(days=>days) end,'TEST note' from fx;
insert into public.spry_memberships(client_id,user_id) select id,'a9100000-0000-4000-8000-0000000000aa' from fx;
set local session_replication_role=origin;
set local role service_role;

do $$ declare r jsonb;rid uuid;n int;m text;
 c1 constant uuid:='a9100000-0000-4000-8000-000000000001';me constant uuid:='a9100000-0000-4000-8000-0000000000aa';
 two constant jsonb:='[{"part":"Quick Win #1","wrong":"The tool in step 2 does not exist.","instead":"Use my CRM."},{"part":"Quick Win #1","wrong":"The price on this line is wrong."}]';
begin
 -- Two problems about the same part, one send: one request, numbered, one founder alert, free fix still included.
 r:=public.spry_submit_revision_items(c1,me,two);
 if r->>'ok'<>'true' or (r->>'items')::int<>2 or r->>'free'<>'true' then raise exception 'two items refused or wrong: %',r;end if;
 rid:=(r->>'id')::uuid;select message into m from public.spry_portal_requests where id=rid;
 if m is distinct from E'Problem 1 of 2\nPart of the Blueprint: Quick Win #1\nWhat is wrong: The tool in step 2 does not exist.\nWhat it should say or do instead: Use my CRM.\n\nProblem 2 of 2\nPart of the Blueprint: Quick Win #1\nWhat is wrong: The price on this line is wrong.\nWhat it should say or do instead: (not given)' then raise exception 'message wrong: %',m;end if;
 select count(*) into n from public.spry_wl_notifications where event_key='blueprint-urgent:revision-request:'||rid::text and target=rid;
 if n<>1 then raise exception 'founder alert count %',n;end if;
 -- One item reads exactly as before (no "Problem 1 of 1").
 r:=public.spry_submit_revision_items(c1,me,'[{"part":"Overview","wrong":"Ten or more characters of trouble."}]');
 if (select message from public.spry_portal_requests where id=(r->>'id')::uuid) not like 'Part of the Blueprint: Overview%' then raise exception 'single item wrong';end if;
 -- No lifetime cap: sends 3..20 in the hour are accepted (the old cap stopped at 5); the 21st in an hour is the flood guard.
 for i in 3..20 loop r:=public.spry_submit_revision_items(c1,me,'[{"part":"Overview","wrong":"Ten or more characters of trouble."}]');
  if r->>'ok'<>'true' then raise exception 'send % refused: %',i,r;end if;end loop;
 if public.spry_submit_revision_items(c1,me,'[{"part":"Overview","wrong":"Ten or more characters of trouble."}]')->>'reason'<>'too_many' then raise exception 'flood guard missing';end if;
 update public.spry_portal_requests set created_at=now()-interval '2 hours' where client_id=c1;
 if public.spry_submit_revision_items(c1,me,'[{"part":"Overview","wrong":"Ten or more characters of trouble."}]')->>'ok'<>'true' then raise exception 'an hour later still refused';end if;
 -- Bad input and forged callers: refused, nothing stored.
 select count(*) into n from public.spry_portal_requests where client_id=c1;
 if public.spry_submit_revision_items(c1,'a9100000-0000-4000-8000-0000000000ab',two)->>'reason'<>'forbidden' then raise exception 'non-member accepted';end if;
 if public.spry_submit_revision_items(c1,me,'[]')->>'reason'<>'invalid' then raise exception 'empty list accepted';end if;
 if public.spry_submit_revision_items(c1,me,'{"part":"x"}')->>'reason'<>'invalid' then raise exception 'non-array accepted';end if;
 if public.spry_submit_revision_items(c1,me,(select jsonb_agg(two->0) from generate_series(1,11)))->>'reason'<>'invalid' then raise exception '11 items accepted';end if;
 r:=public.spry_submit_revision_items(c1,me,'[{"part":"Overview","wrong":"Ten or more characters of trouble."},{"part":"Overview","wrong":"short"}]');
 if r->>'reason'<>'invalid' or (r->>'item')::int<>2 then raise exception 'short second item: %',r;end if;
 if public.spry_submit_revision_items(c1,me,'[{"part":"Overview","wrong":"Ten or more\u0007characters"}]')->>'reason'<>'invalid' then raise exception 'control char accepted';end if;
 if public.spry_submit_revision_items(c1,me,'[{"part":7,"wrong":"Ten or more characters of trouble."}]')->>'reason'<>'invalid' then raise exception 'number part accepted';end if;
 if (select count(*) from public.spry_portal_requests where client_id=c1)<>n then raise exception 'a refused send stored a row';end if;
 -- After the 7 days, and after the free revision: still reaches the founder, free=false.
 r:=public.spry_submit_revision_items('a9100000-0000-4000-8000-000000000008',me,two);
 if r->>'ok'<>'true' or r->>'free'<>'false' then raise exception 'day 8 not accepted or called free: %',r;end if;
 r:=public.spry_submit_revision_items('a9100000-0000-4000-8000-0000000000c2',me,two);
 if r->>'ok'<>'true' or r->>'free'<>'false' then raise exception 'used revision not accepted or called free: %',r;end if;
 -- Earlier terms: no box.
 if public.spry_submit_revision_items('a9100000-0000-4000-8000-0000000000e3',me,two)->>'reason'<>'closed' then raise exception 'earlier terms accepted';end if;
 -- Founder list: every request (more than the old 20), newest first, since_delivery true for these.
 r:=public.spry_founder_revision_requests(c1);
 if jsonb_array_length(r->'requests')<>21 then raise exception 'founder list count %',jsonb_array_length(r->'requests');end if;
 if (r->'requests'->0->>'since_delivery')<>'true' then raise exception 'since_delivery missing: %',r->'requests'->0;end if;
 update public.spry_portal_requests set created_at=now()-interval '3 days' where client_id=c1;
 if (public.spry_founder_revision_requests(c1)->'requests'->0->>'since_delivery')<>'false' then raise exception 'before the delivery called since';end if;
end $$;
rollback;
