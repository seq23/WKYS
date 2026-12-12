begin;
-- Rollback fixture for retention-v7.sql (PD65/PD67). The cutover is moved 30 days back inside this transaction.
-- E: delivered exactly 7 days ago, after the cutover (due: erased). F: delivered 6 days ago (inside its window: kept).
-- G: delivered 40 days ago, before the cutover, so it keeps the 90-day timer it was told (kept).
update public.spry_retention_policy set cutover_at=now()-interval '30 days';
set local session_replication_role=replica;
insert into public.spry_clients(id,name) values
 ('e0000000-0000-4000-8000-00000000000e','TEST retention v7 E'),('f0000000-0000-4000-8000-00000000000f','TEST retention v7 F'),
 ('90000000-0000-4000-8000-000000000009','TEST retention v7 G');
insert into public.spry_assessments(client_id,answers,status,ai_consent_at,draft,ai_review,draft_error,report)
select id,'{"workflows":"TEST secret workflow"}','published',now()-interval '50 days','TEST draft','TEST review','TEST error','TEST delivered Blueprint'
from public.spry_clients where name like 'TEST retention v7 %';
insert into public.spry_assessment_publications(client_id,report,published_at) values
 ('e0000000-0000-4000-8000-00000000000e','TEST delivered Blueprint',now()-interval '7 days'),
 ('f0000000-0000-4000-8000-00000000000f','TEST delivered Blueprint',now()-interval '6 days'),
 ('90000000-0000-4000-8000-000000000009','TEST delivered Blueprint',now()-interval '40 days');
set local session_replication_role=origin;
do $$ declare x jsonb:=public.spry_purge_intake(null,false); a public.spry_assessments%rowtype; begin
 if x->>'state'<>'done' or (x->>'deleted')::int<>1 then raise exception 'v7 sweep counts wrong: %',x; end if;
 select * into a from public.spry_assessments where client_id='e0000000-0000-4000-8000-00000000000e';
 if a.answers<>'{}'::jsonb or a.draft<>'' or a.ai_review<>'' or a.ai_consent_at is not null or a.intake_purged_at is null then raise exception 'E (7 days) not erased'; end if;
 if exists(select 1 from public.spry_assessments where client_id='f0000000-0000-4000-8000-00000000000f' and (answers='{}'::jsonb or intake_purged_at is not null)) then raise exception 'F (6 days) erased early'; end if;
 if exists(select 1 from public.spry_assessments where client_id='90000000-0000-4000-8000-000000000009' and (answers='{}'::jsonb or intake_purged_at is not null)) then raise exception 'G (before cutover, 40 days) erased before its 90 days'; end if;
end $$;
-- The policy row is server-only.
do $$ begin if has_table_privilege('anon','public.spry_retention_policy','select') or has_table_privilege('authenticated','public.spry_retention_policy','select') then raise exception 'policy readable by callers'; end if; end $$;
rollback;
