-- Rollback-only PostgreSQL regression for revision-box-one-text.sql: the one box stores the client's own words as written.
begin;
update public.spry_retention_policy set files_cutover_at=now()-interval '60 days';
set local session_replication_role=replica;
insert into auth.users(id,email) values('a9300000-0000-4000-8000-0000000000aa','test-onebox@example.invalid');
insert into public.spry_clients(id,name) values('a9300000-0000-4000-8000-000000000001','TEST one box');
insert into public.spry_assessments(client_id,answers,status,report,updated_at) values('a9300000-0000-4000-8000-000000000001','{"x":"TEST"}','published','TEST',now());
insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,owner_notes,published_at)
 values('a9300000-0000-4000-8000-000000000001','TEST','TEST',repeat('a',64),'{"t":"TEST"}','TEST',now()-interval '1 day');
insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,published_at,owner_notes)
 values('a9300000-0000-4000-8000-000000000001',1,'TEST',repeat('a',64),'{"t":"TEST"}','TEST',gen_random_uuid(),now()-interval '1 day','TEST');
insert into public.spry_memberships(client_id,user_id) values('a9300000-0000-4000-8000-000000000001','a9300000-0000-4000-8000-0000000000aa');
set local session_replication_role=origin;
set local role service_role;
do $$ declare r jsonb;c constant uuid:='a9300000-0000-4000-8000-000000000001';me constant uuid:='a9300000-0000-4000-8000-0000000000aa';t text:=E'Quick Win #2 names Zapier. We use Make.\nThe CRM price should be $49, not $99.'; begin
 r:=public.spry_submit_revision_items(c,me,jsonb_build_array(jsonb_build_object('part','','wrong',t,'instead','')));
 if r->>'ok'<>'true' then raise exception 'one box refused: %',r;end if;
 if (select message from public.spry_portal_requests where id=(r->>'id')::uuid) is distinct from t then raise exception 'one box not stored as written';end if;
 if public.spry_submit_revision_items(c,me,jsonb_build_array(jsonb_build_object('wrong',repeat('x',5000))))->>'ok'<>'true' then raise exception '5,000 refused';end if;
 if public.spry_submit_revision_items(c,me,jsonb_build_array(jsonb_build_object('wrong',repeat('x',5001))))->>'reason'<>'invalid' then raise exception '5,001 accepted';end if;
 -- Ten full items (about 50,000 characters) fit the widened message check (portal-request-message-wider.sql).
 if public.spry_submit_revision_items(c,me,(select jsonb_agg(jsonb_build_object('part','Part '||g,'wrong',repeat('y',5000),'instead',repeat('z',700))) from generate_series(1,10) g))->>'ok'<>'true' then raise exception 'ten full items refused';end if;
 -- A labelled item still reads as before.
 r:=public.spry_submit_revision_items(c,me,'[{"part":"Overview","wrong":"Ten or more characters of trouble."}]');
 if (select message from public.spry_portal_requests where id=(r->>'id')::uuid) not like 'Part of the Blueprint: Overview%' then raise exception 'labelled item changed';end if;
end $$;
rollback;
