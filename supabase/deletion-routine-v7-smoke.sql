begin;
-- Rollback fixture for deletion-routine-v7.sql (PD65 step 4, PD68/PD143, PD144, PD146, V24). The files cutover is
-- moved 30 days back. A delivered 15 days ago (deleted by the 14-day job), B 13 days ago (kept).
-- U1 paid intake never submitted, last edit 31 days ago: deleted. U2 29 days: kept. U3 31 days, no paid order: kept.
-- U4 31 days, legal hold: waits.
update public.spry_retention_policy set files_cutover_at=now()-interval '30 days',cutover_at=now()-interval '30 days';
set local session_replication_role=replica;
create temp table fx(k text primary key,id uuid,days int) on commit drop;
insert into fx values('A','a7000000-0000-4000-8000-00000000000a',15),('B','a7000000-0000-4000-8000-00000000000b',13),
 ('U1','a7000000-0000-4000-8000-000000000001',31),('U2','a7000000-0000-4000-8000-000000000002',29),
 ('U3','a7000000-0000-4000-8000-000000000003',31),('U4','a7000000-0000-4000-8000-000000000004',31);
insert into auth.users(id,email) values('a7000000-0000-4000-8000-0000000000aa','test-deletion-routine@example.invalid');
insert into public.spry_clients(id,name,retention_hold) select id,'TEST deletion routine '||k,k='U4' from fx;
insert into public.spry_assessments(client_id,answers,status,report,updated_at)
 select id,'{"x":"TEST answer"}',case when k in ('A','B') then 'published' else 'intake' end,case when k in ('A','B') then 'TEST delivered Blueprint' else '' end,
  now()-make_interval(days=>days) from fx;
insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,owner_notes,published_at)
 select id,'TEST delivered Blueprint','TEST proposal',repeat('a',64),'{"t":"TEST"}','TEST note',now()-make_interval(days=>days) from fx where k in ('A','B');
insert into public.spry_blueprint_revisions(client_id,revision,assessment_revision,report,report_sha256,export_json,export_sha256,proposal,proposal_sha256,state,change_note)
 select id,1,1,repeat('TEST content ',20),repeat('a',64),'{"t":"TEST"}',repeat('b',64),'TEST proposal',repeat('c',64),'published','TEST note' from fx where k in ('A','B');
insert into public.spry_blueprint_publication_history(client_id,revision,report,report_sha256,export_json,proposal,review_id,published_at,owner_notes)
 select id,1,'TEST delivered Blueprint',repeat('a',64),'{"t":"TEST"}','TEST proposal',gen_random_uuid(),now()-make_interval(days=>days),'TEST note' from fx where k in ('A','B');
insert into public.spry_contacts(id,client_id,email,name,source)
 select ('a7000000-0000-4000-8000-0000000001'||lpad(row_number() over(order by k)::text,2,'0'))::uuid,id,'test-'||lower(k)||'@example.invalid','TEST '||k,'test' from fx;
insert into public.spry_orders(id,contact_id,kind,amount,status,paid_at)
 select ('a7000000-0000-4000-8000-0000000002'||substr(c.id::text,35,2))::uuid,c.id,'assessment',150000,'paid',now()-interval '40 days'
 from public.spry_contacts c join fx on fx.id=c.client_id where fx.k<>'U3';
set local session_replication_role=origin;

-- PD146: each delivered order gets one key; a second writer gets the first key back.
do $$ declare k1 jsonb; k2 jsonb; begin
 k1:=public.spry_order_key('a7000000-0000-4000-8000-00000000000a','v1.'||repeat('A',43));
 k2:=public.spry_order_key('a7000000-0000-4000-8000-00000000000a','v1.'||repeat('Z',43));
 if k1 is distinct from k2 or k1->>'wrapped_key'<>'v1.'||repeat('A',43) then raise exception 'key race wrong: % %',k1,k2; end if;
 perform public.spry_order_key('a7000000-0000-4000-8000-00000000000b','v1.'||repeat('B',43));
 if public.spry_order_key('a7000000-0000-4000-8000-00000000000a') is distinct from k1 then raise exception 'key read wrong'; end if;
 if public.spry_order_key('a7000000-0000-4000-8000-000000000001')->>'state'<>'none' then raise exception 'keyless order read wrong'; end if;
end $$;
-- Download receipts: counted, content-free.
do $$ declare r jsonb; begin
 perform public.spry_record_download('a7000000-0000-4000-8000-00000000000b');
 r:=public.spry_record_download('a7000000-0000-4000-8000-00000000000b');
 if (r->>'downloads')::int<>2 then raise exception 'download count wrong: %',r; end if;
end $$;

-- The portal's dates: B delivered 13 days ago under the new terms, downloaded, nothing waiting; U1 has no delivery.
do $$ declare w jsonb:=public.spry_order_windows('a7000000-0000-4000-8000-00000000000b'); p timestamptz; begin
 select published_at into p from public.spry_assessment_publications where client_id='a7000000-0000-4000-8000-00000000000b';
 if (w->>'applies')::boolean is not true or (w->>'files_delete_on')::timestamptz<>p+interval '14 days' or (w->>'revision_until')::timestamptz<>p+interval '7 days'
  or (w->>'intake_delete_on')::timestamptz<>p+interval '7 days' or w->>'waiting' is not null or w->>'downloaded_at' is null then raise exception 'windows wrong: %',w; end if;
 if public.spry_order_windows('a7000000-0000-4000-8000-000000000001') is not null then raise exception 'windows for an undelivered order'; end if;
 if public.spry_order_windows('a7000000-0000-4000-8000-000000000004') is not null then raise exception 'windows for an undelivered held order'; end if;
end $$;

-- The 14-day job deletes A: its key is destroyed in the same transaction and its proof record says so; B keeps its key.
do $$ declare x jsonb:=public.spry_purge_files(false); begin
 if (x->>'deleted')::int<>1 then raise exception 'files sweep counts wrong: %',x; end if;
 if exists(select 1 from spry_private.order_keys where client_id='a7000000-0000-4000-8000-00000000000a') then raise exception 'KEY_NOT_DESTROYED: A key survived the purge'; end if;
 if not exists(select 1 from spry_private.order_keys where client_id='a7000000-0000-4000-8000-00000000000b') then raise exception 'B key lost before its window'; end if;
 if public.spry_order_key('a7000000-0000-4000-8000-00000000000a','v1.'||repeat('C',43))->>'state'<>'destroyed'
  or exists(select 1 from spry_private.order_keys where client_id='a7000000-0000-4000-8000-00000000000a') then raise exception 'KEY_NOT_DESTROYED: key reissued after deletion'; end if;
 begin perform public.spry_record_download('a7000000-0000-4000-8000-00000000000a'); raise exception 'LEAK download after deletion';
 exception when others then if sqlerrm like 'LEAK%' then raise; end if; end;
 if not exists(select 1 from public.spry_proof_records r join public.spry_file_deletions d on d.client_id=r.client_id
   where r.client_id='a7000000-0000-4000-8000-00000000000a' and r.files_deleted_at=d.deleted_at and r.key_destroyed_at=d.deleted_at and r.early_delete_at is null)
  then raise exception 'proof record missing the deletion: %',(select to_jsonb(r) from public.spry_proof_records r where client_id='a7000000-0000-4000-8000-00000000000a'); end if;
end $$;
do $$ begin if public.spry_order_windows('a7000000-0000-4000-8000-00000000000a') is not null then raise exception 'windows still shown after deletion'; end if; end $$;

-- PD144: a restore brings A's files and key back (simulated: the rows reappear and the cluster identity differs).
-- The gate re-erases A with its original deletion date and destroys the key again; a second call is clean.
create temp table orig on commit drop as select client_id,deleted_at from public.spry_file_deletions where client_id='a7000000-0000-4000-8000-00000000000a';
set local session_replication_role=replica;
update public.spry_assessment_publications set report='TEST delivered Blueprint',files_deleted_at=null,export_json='{"t":"TEST"}' where client_id='a7000000-0000-4000-8000-00000000000a';
update public.spry_blueprint_revisions set report=repeat('TEST content ',20) where client_id='a7000000-0000-4000-8000-00000000000a';
insert into spry_private.order_keys(client_id,wrapped_key) values('a7000000-0000-4000-8000-00000000000a','v1.'||repeat('A',43));
update spry_private.restore_guard set cluster_identity='0:1';
set local session_replication_role=origin;
do $$ declare x jsonb:=public.spry_restore_gate(); begin
 if x->>'state'<>'repurged' or (x->>'reerased')::int<>1 then raise exception 'RESTORE_NOT_REPURGED: %',x; end if;
 if exists(select 1 from public.spry_assessment_publications where client_id='a7000000-0000-4000-8000-00000000000a' and (files_deleted_at is null or report like '%TEST%'))
  or exists(select 1 from public.spry_blueprint_revisions where client_id='a7000000-0000-4000-8000-00000000000a' and report<>'') then raise exception 'RESTORE_NOT_REPURGED: files back after the gate'; end if;
 if exists(select 1 from spry_private.order_keys where client_id='a7000000-0000-4000-8000-00000000000a') then raise exception 'KEY_NOT_DESTROYED: restored key survived the gate'; end if;
 if not exists(select 1 from public.spry_file_deletions d join orig o using(client_id) where d.deleted_at=o.deleted_at) then raise exception 'restore changed the original deletion date'; end if;
 if not exists(select 1 from public.spry_assessment_publications where client_id='a7000000-0000-4000-8000-00000000000b' and report like '%TEST%') then raise exception 'restore erased an order the log never deleted'; end if;
 x:=public.spry_restore_gate();
 if x->>'state'<>'clean' then raise exception 'second gate call not clean: %',x; end if;
 if not exists(select 1 from public.spry_deletion_runs where stage='restore' and deleted=1) then raise exception 'restore run row missing'; end if;
end $$;

-- PD65 step 4: paid intakes never submitted are deleted 30 days after the last edit.
do $$ declare x jsonb:=public.spry_purge_unsubmitted(false); kept text[]; begin
 if (x->>'deleted')::int<>1 or (x->>'waiting')::int<>1 then raise exception 'unsubmitted counts wrong: %',x; end if;
 select array_agg(fx.k order by fx.k) into kept from public.spry_assessments a join fx on fx.id=a.client_id where a.answers<>'{}'::jsonb and fx.k like 'U%';
 if kept is distinct from array['U2','U3','U4'] then raise exception 'unsubmitted kept set wrong: %',kept; end if;
 if not exists(select 1 from public.spry_assessments where client_id='a7000000-0000-4000-8000-000000000001' and autosave_deleted_at is not null and ai_consent_at is null) then raise exception 'U1 not marked deleted'; end if;
 if (public.spry_purge_unsubmitted(false))->>'state'<>'not_due' then raise exception 'unsubmitted ran twice in 20 hours'; end if;
end $$;

-- PD68/PD143: the proof record. The sweep writes one per paid order; an email is a salted hash, never the address.
do $$ declare x jsonb:=public.spry_proof_sweep(false); begin
 if (x->>'checked')::int<>5 then raise exception 'proof sweep checked wrong: %',x; end if;
 if exists(select 1 from public.spry_proof_records r where r.client_id::text like 'a7000000%' and (r.email_sha256 is null or r.email_sha256 like '%@%'
   or r.email_sha256=encode(extensions.digest('test-a@example.invalid','sha256'),'hex'))) then raise exception 'proof email not a salted hash'; end if;
 if exists(select 1 from public.spry_proof_records r where to_jsonb(r)::text ~* 'TEST (answer|delivered|content|note|proposal)|example\.invalid') then raise exception 'PROOF_HAS_CONTENT'; end if;
 if not exists(select 1 from public.spry_proof_records where client_id='a7000000-0000-4000-8000-00000000000b' and downloads=2 and first_download_at is not null and file_sha256->>'blueprint_v1'=repeat('a',64)) then raise exception 'proof record missing downloads or hashes'; end if;
end $$;
-- Content never fits: a term carrying text, a hash map with prose, a free-text line id.
do $$ begin
 begin update public.spry_proof_records set accepted_terms='[{"doc":"agreement_assessment","version":"1","sha256":"'||repeat('a',64)||'","at":"2026-12-01T00:00:00Z","text":"TEST answer"}]' where client_id='a7000000-0000-4000-8000-00000000000b';
  raise exception 'LEAK terms text'; exception when others then if sqlerrm like 'LEAK%' then raise; end if; end;
 begin update public.spry_proof_records set file_sha256='{"blueprint_v1":"our plan for the shop"}' where client_id='a7000000-0000-4000-8000-00000000000b';
  raise exception 'LEAK hash prose'; exception when others then if sqlerrm like 'LEAK%' then raise; end if; end;
 begin update public.spry_proof_records set line_ids=array['notice_4','Our shop answers'] where client_id='a7000000-0000-4000-8000-00000000000b';
  raise exception 'LEAK line text'; exception when others then if sqlerrm like 'LEAK%' then raise; end if; end;
end $$;
-- 7 years: a record bought 7 years and a day ago is deleted, one bought 7 years less a day ago stays, a held one waits.
insert into public.spry_proof_records(order_id,client_id,purchased_at,order_status,legal_hold) values
 ('a7000000-0000-4000-8000-0000000003a1','a7000000-0000-4000-8000-0000000003a1',now()-interval '7 years 1 day','paid',false),
 ('a7000000-0000-4000-8000-0000000003a2','a7000000-0000-4000-8000-0000000003a2',now()-interval '7 years'+interval '1 day','paid',false),
 ('a7000000-0000-4000-8000-0000000003a3','a7000000-0000-4000-8000-0000000003a3',now()-interval '8 years','paid',true);
delete from public.spry_deletion_runs where stage='proof';
do $$ declare x jsonb:=public.spry_proof_sweep(false); begin
 if (x->>'deleted')::int<>1 or (x->>'waiting')::int<>1 then raise exception 'proof expiry counts wrong: %',x; end if;
 if exists(select 1 from public.spry_proof_records where order_id='a7000000-0000-4000-8000-0000000003a1') then raise exception 'EXPIRED_PROOF_REMAINS'; end if;
 if not exists(select 1 from public.spry_proof_records where order_id='a7000000-0000-4000-8000-0000000003a2') then raise exception 'proof deleted before 7 years'; end if;
 if not exists(select 1 from public.spry_proof_records where order_id='a7000000-0000-4000-8000-0000000003a3') then raise exception 'held proof deleted'; end if;
end $$;
do $$ begin
 if has_table_privilege('authenticated','public.spry_proof_records','select') or has_table_privilege('service_role','spry_private.order_keys','select')
  or has_function_privilege('anon','public.spry_restore_gate()','execute') or has_function_privilege('authenticated','public.spry_order_key(uuid,text)','execute')
  or has_table_privilege('service_role','spry_private.proof_salt','select') then raise exception 'privileges too wide'; end if;
end $$;
rollback;
