begin;
-- Rollback fixture for intake-retention.sql. Seeds with triggers and foreign keys off (replica role), then runs the
-- real function with them on. A: delivered exactly 90 days ago (due). B: delivered 89 days ago (too new).
-- C: delivered 120 days ago with a queued draft job (waits). D: not delivered, erased on request.
set local session_replication_role=replica;
insert into public.spry_clients(id,name) values
 ('a0000000-0000-4000-8000-00000000000a','TEST retention A'),('b0000000-0000-4000-8000-00000000000b','TEST retention B'),
 ('c0000000-0000-4000-8000-00000000000c','TEST retention C'),('d0000000-0000-4000-8000-00000000000d','TEST retention D');
insert into public.spry_contacts(id,client_id,email,name,source) values
 ('a1000000-0000-4000-8000-00000000000a','a0000000-0000-4000-8000-00000000000a','test-a@example.com','TEST A','test'),
 ('c1000000-0000-4000-8000-00000000000c','c0000000-0000-4000-8000-00000000000c','test-c@example.com','TEST C','test'),
 ('d1000000-0000-4000-8000-00000000000d','d0000000-0000-4000-8000-00000000000d','test-d@example.com','TEST D','test');
insert into public.spry_orders(contact_id,kind,amount,status) values('a1000000-0000-4000-8000-00000000000a','assessment',150000,'paid');
insert into public.spry_assessments(client_id,answers,status,ai_consent_at,draft,ai_review,draft_error,report)
select id,'{"workflows":"TEST secret workflow"}','published',now()-interval '100 days','TEST draft','TEST review','TEST error','TEST delivered Blueprint'
from public.spry_clients where name like 'TEST retention %' and name<>'TEST retention D';
insert into public.spry_assessments(client_id,answers,status,ai_consent_at,draft) values('d0000000-0000-4000-8000-00000000000d','{"workflows":"TEST D"}','submitted',now(),'TEST D draft');
insert into public.spry_assessment_publications(client_id,report,published_at) values
 ('a0000000-0000-4000-8000-00000000000a','TEST delivered Blueprint',now()-interval '90 days'),
 ('b0000000-0000-4000-8000-00000000000b','TEST delivered Blueprint',now()-interval '89 days'),
 ('c0000000-0000-4000-8000-00000000000c','TEST delivered Blueprint',now()-interval '120 days');
insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,report,report_sha256,export_json,export_sha256,proposal_sha256,state,change_note)
select 'a0000000-0000-4000-8000-00000000000a',v,1,repeat('TEST Blueprint text ',10),repeat('a',64),'{}',repeat('b',64),repeat('c',64),s,'TEST'
from (values(1,'rejected'),(2,'held'),(3,'published')) x(v,s);
insert into public.spry_blueprint_owner_notes(client_id,revision,report_sha256,note,actor) values('a0000000-0000-4000-8000-00000000000a',2,repeat('a',64),'TEST note','00000000-0000-4000-8000-000000000001');
insert into public.spry_automation_jobs(kind,dedupe_key,contact_id,state) values('assessment_draft','TEST-retention-c','c1000000-0000-4000-8000-00000000000c','queued');
set local session_replication_role=origin;
create temp table r(k text primary key,v jsonb);
-- A dry run counts and changes nothing.
insert into r values('dry',public.spry_purge_intake(null,true));
do $$ declare x jsonb:=(select v from r where k='dry'); begin
 if (x->>'deleted')::int<>1 or (x->>'waiting')::int<>1 or (x->>'checked')::int<3 or (x->>'revisions_deleted')::int<>1 or (x->>'revisions_kept')::int<>1
 then raise exception 'dry run counts wrong: %',x; end if;
 if (select answers from public.spry_assessments where client_id='a0000000-0000-4000-8000-00000000000a')='{}'::jsonb then raise exception 'dry run erased'; end if;
end $$;
insert into r values('real',public.spry_purge_intake(null,false));
do $$ declare x jsonb:=(select v from r where k='real'); a public.spry_assessments%rowtype; begin
 if (x->>'deleted')::int<>1 or x->>'dry_run'<>'false' then raise exception 'real run counts wrong: %',x; end if;
 select * into a from public.spry_assessments where client_id='a0000000-0000-4000-8000-00000000000a';
 if a.answers<>'{}'::jsonb or a.draft<>'' or a.ai_review<>'' or a.draft_error<>'' or a.ai_consent_at is not null or a.intake_purged_at is null then raise exception 'A not erased'; end if;
 if a.report<>'TEST delivered Blueprint' then raise exception 'A delivered Blueprint lost'; end if;
 if not exists(select 1 from public.spry_assessment_publications where client_id=a.client_id) then raise exception 'A publication lost'; end if;
 if (select array_agg(revision order by revision) from public.spry_blueprint_revisions where client_id=a.client_id)<>array[2,3] then raise exception 'A revisions wrong'; end if;
 if not exists(select 1 from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id where c.client_id=a.client_id and o.status='paid') then raise exception 'A payment lost'; end if;
 if exists(select 1 from public.spry_assessments where client_id in ('b0000000-0000-4000-8000-00000000000b','c0000000-0000-4000-8000-00000000000c') and (answers='{}'::jsonb or intake_purged_at is not null)) then raise exception 'B or C erased early'; end if;
 if (select count(*) from public.spry_retention_runs where scope='scheduled')<>2 then raise exception 'runs not logged'; end if;
end $$;
-- A second real sweep the same day does nothing.
do $$ begin if public.spry_purge_intake(null,false)->>'state'<>'not_due' then raise exception 'second sweep ran'; end if; end $$;
-- On request: refused while a draft job is pending, done at once otherwise (even before delivery).
do $$ begin perform public.spry_purge_intake('c0000000-0000-4000-8000-00000000000c',false); raise exception 'pending job not refused';
exception when others then if sqlerrm<>'assessment job pending' then raise; end if; end $$;
do $$ declare x jsonb:=public.spry_purge_intake(public.spry_retention_client('test-d@example.com'),false); begin
 if (x->>'deleted')::int<>1 or (select answers from public.spry_assessments where client_id='d0000000-0000-4000-8000-00000000000d')<>'{}'::jsonb then raise exception 'D not erased: %',x; end if;
end $$;
-- Callers outside the server cannot run either function.
do $$ begin if has_function_privilege('anon','public.spry_purge_intake(uuid,boolean)','execute') or has_function_privilege('authenticated','public.spry_purge_intake(uuid,boolean)','execute') or has_function_privilege('anon','public.spry_retention_client(text)','execute') or has_function_privilege('authenticated','public.spry_retention_client(text)','execute') then raise exception 'purge callable by browser roles'; end if; end $$;
rollback;
