begin;
-- Rollback fixture for file-deletion-v7.sql (PD65 step 3 / PD66 / V24). The files cutover is moved 30 days back here.
-- A 15 days after delivery: deleted. H exactly 14 days: deleted. B 13 days: kept. C 15 days, legal hold: kept.
-- D 15 days, open card dispute: kept. E 15 days, revision in progress: kept. G first delivered 20 days ago, revised
-- 5 days ago: kept (the revision has its own 14 days). F first delivered 40 days ago, before the cutover, last
-- revised 20 days ago: kept (old terms).
update public.spry_retention_policy set files_cutover_at=now()-interval '30 days';
set local session_replication_role=replica;
create temp table fx(k text primary key,id uuid,days int) on commit drop;
insert into fx values('A','a1000000-0000-4000-8000-00000000000a',15),('H','a1000000-0000-4000-8000-000000000008',14),
 ('B','a1000000-0000-4000-8000-00000000000b',13),('C','a1000000-0000-4000-8000-00000000000c',15),
 ('D','a1000000-0000-4000-8000-00000000000d',15),('E','a1000000-0000-4000-8000-00000000000e',15),
 ('G','a1000000-0000-4000-8000-000000000007',5),('F','a1000000-0000-4000-8000-00000000000f',20);
insert into auth.users(id,email) values('a1000000-0000-4000-8000-0000000000aa','test-file-deletion@example.invalid');
insert into public.spry_clients(id,name,retention_hold) select id,'TEST file deletion '||k,k='C' from fx;
insert into public.spry_memberships(client_id,user_id) select id,'a1000000-0000-4000-8000-0000000000aa' from fx;
insert into public.spry_assessments(client_id,answers,status,report) select id,'{"x":"TEST answer"}','published','TEST delivered Blueprint' from fx;
insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,owner_notes,published_at)
 select id,'TEST delivered Blueprint','TEST proposal',repeat('a',64),'{"t":"TEST"}','TEST note',now()-make_interval(days=>days) from fx;
insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,report,report_sha256,export_json,export_sha256,proposal,proposal_sha256,state,change_note)
 select id,1,1,repeat('TEST content ',20),repeat('a',64),'{"t":"TEST"}',repeat('b',64),'TEST proposal',repeat('c',64),'published','TEST note' from fx;
insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,report,report_sha256,export_json,export_sha256,proposal,proposal_sha256,state,change_note)
 select id,2,1,repeat('TEST content ',20),repeat('d',64),'{"t":"TEST"}',repeat('b',64),'',repeat('c',64),'needs_qa','TEST revision' from fx where k='E';
insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,published_at,owner_notes)
 select id,1,'TEST delivered Blueprint',repeat('a',64),'{"t":"TEST"}','TEST proposal',gen_random_uuid(),
  now()-make_interval(days=>case k when 'G' then 20 when 'F' then 40 else days end),'TEST note' from fx;
insert into public.spry_blueprint_owner_notes(client_id,revision,report_sha256,note,actor) select id,1,repeat('a',64),'TEST owner note','a1000000-0000-4000-8000-0000000000aa' from fx;
insert into public.spry_blueprint_owner_note_events(client_id,revision,actor,action,note) select id,1,'a1000000-0000-4000-8000-0000000000aa','save','TEST owner note' from fx;
insert into public.spry_portal_requests(client_id,user_id,subject,message) select id,'a1000000-0000-4000-8000-0000000000aa','TEST step','TEST pasted step text' from fx;
insert into public.spry_contacts(id,client_id,email,name,source) values('a1000000-0000-4000-8000-0000000000dd','a1000000-0000-4000-8000-00000000000d','test-d@example.invalid','TEST D','test');
insert into public.spry_orders(id,contact_id,kind,amount,status) values('a1000000-0000-4000-8000-0000000000de','a1000000-0000-4000-8000-0000000000dd','assessment',1500,'paid');
insert into public.spry_financial_observations(order_id,intent_id,collected_cents,refunded_cents,dispute_state,currency)
 values('a1000000-0000-4000-8000-0000000000de','pi_TEST_file_deletion',150000,0,'open','usd');
-- The files_deleted email goes to the paid buyer contact on a deleted order (one contact per workspace): A's buyer has
-- a paid order; H's contact has none (no email).
insert into public.spry_contacts(id,client_id,email,name,source) values
 ('a1000000-0000-4000-8000-0000000000a1','a1000000-0000-4000-8000-00000000000a','test-a1@example.invalid','TEST A1','test'),
 ('a1000000-0000-4000-8000-0000000000a3','a1000000-0000-4000-8000-000000000008','test-h@example.invalid','TEST H unpaid','test');
insert into public.spry_orders(id,contact_id,kind,amount,status) values
 ('a1000000-0000-4000-8000-0000000000b1','a1000000-0000-4000-8000-0000000000a1','assessment',150000,'paid');
update public.spry_launch_settings set started_at=now()-interval '1 day' where id;
set local session_replication_role=origin;

do $$ declare x jsonb:=public.spry_purge_files(true); begin
 if x->>'state'<>'done' or (x->>'deleted')::int<>2 or (x->>'waiting')::int<>3 or (x->>'old_terms')::int<>1 then raise exception 'dry run counts wrong: %',x; end if;
 if exists(select 1 from public.spry_assessment_publications where files_deleted_at is not null) then raise exception 'dry run deleted files'; end if;
end $$;

do $$ declare x jsonb:=public.spry_purge_files(false); kept text[]; begin
 if x->>'state'<>'done' or (x->>'deleted')::int<>2 or (x->>'waiting')::int<>3 or (x->>'old_terms')::int<>1 then raise exception 'sweep counts wrong: %',x; end if;
 -- A and H: every stored copy is gone; the content-free record survives.
 if exists(select 1 from public.spry_assessment_publications p join fx on fx.id=p.client_id where fx.k in ('A','H')
   and (p.files_deleted_at is null or p.report like '%TEST%' or p.export_json is not null or p.owner_notes is not null or p.proposal<>'' or p.report_sha256<>repeat('a',64))) then raise exception 'publication not erased or hash lost'; end if;
 if exists(select 1 from public.spry_assessments a join fx on fx.id=a.client_id where fx.k in ('A','H') and (a.report like '%TEST%' or a.answers<>'{}'::jsonb)) then raise exception 'assessment copy survived'; end if;
 if exists(select 1 from public.spry_blueprint_revisions r join fx on fx.id=r.client_id where fx.k in ('A','H') and (r.report<>'' or r.export_json<>'{}'::jsonb or r.proposal<>'' or r.change_note<>'' or r.report_sha256<>repeat('a',64) or r.state<>'published')) then raise exception 'revision copy survived'; end if;
 if exists(select 1 from public.spry_blueprint_publication_history h join fx on fx.id=h.client_id where fx.k in ('A','H') and (h.report<>'' or h.export_json<>'{}'::jsonb or h.owner_notes is not null or h.report_sha256<>repeat('a',64))) then raise exception 'history copy survived'; end if;
 if exists(select 1 from public.spry_blueprint_owner_notes n join fx on fx.id=n.client_id where fx.k in ('A','H'))
  or exists(select 1 from public.spry_blueprint_owner_note_events n join fx on fx.id=n.client_id where fx.k in ('A','H') and n.note is not null)
  or exists(select 1 from public.spry_portal_requests n join fx on fx.id=n.client_id where fx.k in ('A','H')) then raise exception 'notes or support requests survived'; end if;
 if (select count(*) from public.spry_file_deletions d join fx on fx.id=d.client_id where fx.k in ('A','H') and d.report_sha256=repeat('a',64) and d.revisions_erased=1 and d.history_erased=1)<>2 then raise exception 'deletion log rows wrong'; end if;
 -- Everyone else keeps every copy.
 select array_agg(fx.k order by fx.k) into kept from public.spry_assessment_publications p join fx on fx.id=p.client_id
  where p.files_deleted_at is null and p.report='TEST delivered Blueprint' and exists(select 1 from public.spry_blueprint_revisions r where r.client_id=p.client_id and r.report<>'')
  and exists(select 1 from public.spry_portal_requests q where q.client_id=p.client_id);
 if kept is distinct from array['B','C','D','E','F','G'] then raise exception 'kept set wrong: %',kept; end if;
end $$;

-- The files_deleted email: one row per deleted order for its paid buyer, a stable dedupe key (queued once), nothing for
-- an unpaid contact or for an order whose files are kept.
do $$ declare keys text[]; n integer; begin
 select array_agg(dedupe_key order by dedupe_key) into keys from public.spry_lifecycle_eligible where kind='files_deleted';
 if keys is distinct from array['a1000000-0000-4000-8000-0000000000a1:files_deleted:a1000000-0000-4000-8000-00000000000a'] then raise exception 'files_deleted recipients wrong: %',keys; end if;
 insert into public.spry_lifecycle_jobs(contact_id,kind,dedupe_key,due_at) select contact_id,kind,dedupe_key,due_at from public.spry_lifecycle_eligible where kind='files_deleted' on conflict(dedupe_key) do nothing;
 insert into public.spry_lifecycle_jobs(contact_id,kind,dedupe_key,due_at) select contact_id,kind,dedupe_key,due_at from public.spry_lifecycle_eligible where kind='files_deleted' on conflict(dedupe_key) do nothing;
 select count(*) into n from public.spry_lifecycle_jobs where kind='files_deleted';
 if n<>1 then raise exception 'files_deleted queued % times, expected once',n; end if;
end $$;

-- The early delete on request (PD66) removes what the 14-day job removes, before the window closes: R (3 days after
-- delivery) is deleted at once. RH (legal hold) and RR (revision in progress) are refused and keep every copy.
set local session_replication_role=replica;
create temp table rx(k text primary key,id uuid) on commit drop;
insert into rx values('R','a2000000-0000-4000-8000-00000000000a'),('RH','a2000000-0000-4000-8000-00000000000b'),('RR','a2000000-0000-4000-8000-00000000000c');
insert into public.spry_clients(id,name,retention_hold) select id,'TEST early delete '||k,k='RH' from rx;
insert into public.spry_assessments(client_id,answers,status,report) select id,'{"x":"TEST answer"}','published','TEST delivered Blueprint' from rx;
insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,owner_notes,published_at)
 select id,'TEST delivered Blueprint','TEST proposal',repeat('a',64),'{"t":"TEST"}','TEST note',now()-interval '3 days' from rx;
insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,report,report_sha256,export_json,export_sha256,proposal,proposal_sha256,state,change_note)
 select id,1,1,repeat('TEST content ',20),repeat('a',64),'{"t":"TEST"}',repeat('b',64),'TEST proposal',repeat('c',64),'published','TEST note' from rx;
insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,report,report_sha256,export_json,export_sha256,proposal,proposal_sha256,state,change_note)
 select id,2,1,repeat('TEST content ',20),repeat('d',64),'{"t":"TEST"}',repeat('b',64),'',repeat('c',64),'needs_qa','TEST revision' from rx where k='RR';
insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,published_at,owner_notes)
 select id,1,'TEST delivered Blueprint',repeat('a',64),'{"t":"TEST"}','TEST proposal',gen_random_uuid(),now()-interval '3 days','TEST note' from rx;
insert into public.spry_blueprint_owner_notes(client_id,revision,report_sha256,note,actor) select id,1,repeat('a',64),'TEST owner note','a1000000-0000-4000-8000-0000000000aa' from rx;
insert into public.spry_blueprint_owner_note_events(client_id,revision,actor,action,note) select id,1,'a1000000-0000-4000-8000-0000000000aa','save','TEST owner note' from rx;
insert into public.spry_memberships(client_id,user_id) select id,'a1000000-0000-4000-8000-0000000000aa' from rx;
insert into public.spry_portal_requests(client_id,user_id,subject,message) select id,'a1000000-0000-4000-8000-0000000000aa','TEST step','TEST pasted step text' from rx;
insert into public.spry_contacts(id,client_id,email,name,source) values('a2000000-0000-4000-8000-0000000000a1','a2000000-0000-4000-8000-00000000000a','test-r@example.invalid','TEST R','test');
insert into public.spry_orders(id,contact_id,kind,amount,status) values('a2000000-0000-4000-8000-0000000000b1','a2000000-0000-4000-8000-0000000000a1','assessment',150000,'paid');
set local session_replication_role=origin;

do $$ declare r jsonb; again jsonb; begin
 r:=public.spry_delete_delivered_blueprint('a2000000-0000-4000-8000-00000000000a','TEST buyer asked for early deletion',null);
 if (r->>'deleted')::boolean is not true or r->>'files_deleted_at' is null or r->>'report_sha256'<>repeat('a',64) then raise exception 'early delete receipt wrong: %',r; end if;
 if exists(select 1 from public.spry_assessment_publications where client_id='a2000000-0000-4000-8000-00000000000a'
   and (files_deleted_at is null or report<>'[Deleted at customer request]' or export_json is not null or owner_notes is not null or proposal<>'' or report_sha256<>repeat('a',64))) then raise exception 'early delete: publication not erased or hash lost'; end if;
 if exists(select 1 from public.spry_assessments where client_id='a2000000-0000-4000-8000-00000000000a' and (answers<>'{}'::jsonb or report like '%TEST%')) then raise exception 'early delete: intake or copy survived'; end if;
 -- The revision and history text the on-request path used to leave behind.
 if exists(select 1 from public.spry_blueprint_revisions where client_id='a2000000-0000-4000-8000-00000000000a' and (report<>'' or export_json<>'{}'::jsonb or proposal<>'' or change_note<>'' or report_sha256<>repeat('a',64) or state<>'published')) then raise exception 'early delete: revision text survived or fingerprint lost'; end if;
 if exists(select 1 from public.spry_blueprint_publication_history where client_id='a2000000-0000-4000-8000-00000000000a' and (report<>'' or export_json<>'{}'::jsonb or proposal<>'' or owner_notes is not null or report_sha256<>repeat('a',64))) then raise exception 'early delete: history text survived or fingerprint lost'; end if;
 if exists(select 1 from public.spry_blueprint_owner_notes where client_id='a2000000-0000-4000-8000-00000000000a')
  or exists(select 1 from public.spry_blueprint_owner_note_events where client_id='a2000000-0000-4000-8000-00000000000a' and note is not null)
  or exists(select 1 from public.spry_portal_requests where client_id='a2000000-0000-4000-8000-00000000000a') then raise exception 'early delete: notes or support requests survived'; end if;
 if not exists(select 1 from public.spry_file_deletions where client_id='a2000000-0000-4000-8000-00000000000a' and requested and revisions_erased=1 and history_erased=1) then raise exception 'early delete: deletion log row wrong'; end if;
 if not exists(select 1 from public.spry_orders where id='a2000000-0000-4000-8000-0000000000b1' and status='paid') then raise exception 'early delete: receipt (order) lost'; end if;
 -- The early delete sends its own confirmation; the lifecycle email is for the 14-day job only (one email per deletion).
 if exists(select 1 from public.spry_lifecycle_eligible where kind='files_deleted' and dedupe_key like '%a2000000-0000-4000-8000-00000000000a') then raise exception 'early delete queued a second email'; end if;
 again:=public.spry_delete_delivered_blueprint('a2000000-0000-4000-8000-00000000000a','TEST buyer asked for early deletion',null);
 if (again->>'already_deleted')::boolean is not true or (select count(*) from public.spry_privacy_deletion_events where client_id='a2000000-0000-4000-8000-00000000000a')<>1 then raise exception 'repeat early delete not a no-op: %',again; end if;
 begin perform public.spry_delete_delivered_blueprint('a2000000-0000-4000-8000-00000000000b','TEST buyer asked for early deletion',null);
  raise exception 'LEAK hold'; exception when others then if sqlerrm not like 'Legal hold%' then raise; end if; end;
 begin perform public.spry_delete_delivered_blueprint('a2000000-0000-4000-8000-00000000000c','TEST buyer asked for early deletion',null);
  raise exception 'LEAK revision'; exception when others then if sqlerrm not like 'revision in progress%' then raise; end if; end;
 if (select count(*) from public.spry_assessment_publications p join rx on rx.id=p.client_id where rx.k in ('RH','RR') and p.files_deleted_at is null and p.report='TEST delivered Blueprint'
   and exists(select 1 from public.spry_blueprint_revisions r where r.client_id=p.client_id and r.report<>'')
   and exists(select 1 from public.spry_portal_requests q where q.client_id=p.client_id))<>2 then raise exception 'a refused early delete changed something'; end if;
 if (select retention_hold from public.spry_clients where id='a2000000-0000-4000-8000-00000000000b') is not true then raise exception 'early delete cleared the legal hold'; end if;
end $$;

-- At most one real run per 20 hours.
do $$ begin if public.spry_purge_files(false)->>'state'<>'not_due' then raise exception 'second run not gated'; end if; end $$;

-- The locks stay on outside the named path, even with the session flag forged for an order with no log row.
do $$ begin
 perform set_config('spry.file_purge','a1000000-0000-4000-8000-00000000000b',true);
 begin update public.spry_blueprint_revisions set report='',export_json='{}',proposal='',change_note='' where client_id='a1000000-0000-4000-8000-00000000000b';
  raise exception 'LEAK revision'; exception when others then if sqlerrm like 'LEAK%' then raise; end if; end;
 begin update public.spry_blueprint_publication_history set report='',export_json='{}',proposal='',owner_notes=null where client_id='a1000000-0000-4000-8000-00000000000b';
  raise exception 'LEAK history'; exception when others then if sqlerrm like 'LEAK%' then raise; end if; end;
 begin delete from public.spry_blueprint_publication_history where client_id='a1000000-0000-4000-8000-00000000000a';
  raise exception 'LEAK history delete'; exception when others then if sqlerrm like 'LEAK%' then raise; end if; end;
 begin update public.spry_assessment_publications set report='TEST republish' where client_id='a1000000-0000-4000-8000-00000000000a';
  raise exception 'LEAK republish'; exception when others then if sqlerrm like 'LEAK%' then raise; end if; end;
 perform set_config('spry.file_purge','',true);
end $$;

-- The republish lock holds on its own, even if a release passed every approval guard (those guards are set aside here).
alter table public.spry_assessment_publications disable trigger spry_guard_publication_binding,disable trigger spry_p18_human_publication_update,
 disable trigger spry_p18_a_copy_owner_note,disable trigger spry_p18_owner_note_snapshot_immutable;
do $$ begin
 begin update public.spry_assessment_publications set report='TEST republish',files_deleted_at=null where client_id='a1000000-0000-4000-8000-00000000000a';
  raise exception 'LEAK lock'; exception when others then if sqlerrm like 'LEAK%' then raise; end if; end;
 update public.spry_assessment_publications set report='TEST still editable before deletion' where client_id='a1000000-0000-4000-8000-00000000000b';
end $$;
do $$ begin if has_table_privilege('authenticated','public.spry_file_deletions','select') or has_function_privilege('anon','public.spry_purge_files(boolean)','execute') or has_function_privilege('authenticated','public.spry_purge_files(boolean)','execute') then raise exception 'deletion path open to callers'; end if; end $$;
rollback;
