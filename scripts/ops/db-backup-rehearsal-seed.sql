-- Rehearsal data for the backup workflow's PR job (.github/workflows/db-backup.yml), on a disposable local Supabase
-- with every migration applied. All rows are marked TEST. A was delivered 15 days ago (its files are past the 14-day
-- window but not yet deleted, as if the backup was taken just before the daily deletion ran); B 13 days ago (kept).
-- After the restore, the drill must erase A's files again and keep B's.
begin;
update public.spry_retention_policy set files_cutover_at=now()-interval '30 days',cutover_at=now()-interval '30 days';
set local session_replication_role=replica;
create temp table fx(k text primary key,id uuid,days int) on commit drop;
insert into fx values('A','b7000000-0000-4000-8000-00000000000a',15),('B','b7000000-0000-4000-8000-00000000000b',13);
insert into auth.users(id,email) values('b7000000-0000-4000-8000-0000000000aa','test-db-backup-rehearsal@example.invalid');
insert into public.spry_clients(id,name) select id,'TEST backup rehearsal '||k from fx;
insert into public.spry_assessments(client_id,answers,status,report,updated_at)
 select id,'{"x":"TEST answer"}','published','TEST delivered Blueprint',now()-make_interval(days=>days) from fx;
insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,owner_notes,published_at)
 select id,'TEST delivered Blueprint','TEST proposal',repeat('a',64),'{"t":"TEST"}','TEST note',now()-make_interval(days=>days) from fx;
insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,report,report_sha256,export_json,export_sha256,proposal,proposal_sha256,state,change_note)
 select id,1,1,repeat('TEST content ',20),repeat('a',64),'{"t":"TEST"}',repeat('b',64),'TEST proposal',repeat('c',64),'published','TEST note' from fx;
insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,published_at,owner_notes)
 select id,1,'TEST delivered Blueprint',repeat('a',64),'{"t":"TEST"}','TEST proposal',gen_random_uuid(),now()-make_interval(days=>days),'TEST note' from fx;
insert into public.spry_contacts(id,client_id,email,name,source)
 select ('b7000000-0000-4000-8000-0000000001'||lpad(row_number() over(order by k)::text,2,'0'))::uuid,id,'test-'||lower(k)||'@example.invalid','TEST '||k,'test' from fx;
insert into public.spry_orders(id,contact_id,kind,amount,status,paid_at)
 select ('b7000000-0000-4000-8000-0000000002'||substr(c.id::text,35,2))::uuid,c.id,'assessment',150000,'paid',now()-interval '40 days'
 from public.spry_contacts c join fx on fx.id=c.client_id;
set local session_replication_role=origin;
commit;
