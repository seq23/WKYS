begin;
-- Rollback fixture for deletion-emails-v7.sql (PD65 step 4, PD66). Read as service_role, the sender's role.
-- R1 delivered 4 days ago (day 3, 8 and the last 3 days belong to revision-request-and-drip.sql), never downloaded: today's reminder. R2 downloaded after delivery: none. R3 delivered today:
-- none (the delivery email is today's). R4 delivered 15 days ago: none. R5 legal hold: none (its files will not go on
-- that date). I1 intake last edited 8 days ago: the day-7 reminder only. I2 24 days ago: the day-23 reminder only.
-- I3 answers deleted by the 30-day rule: the deleted email. I4 submitted: nothing.
update public.spry_retention_policy set files_cutover_at=now()-interval '30 days';
update public.spry_launch_settings set started_at=now()-interval '60 days' where id;
set local session_replication_role=replica;
create temp table fx(k text primary key,id uuid,days int) on commit drop;
insert into fx values('R1','a8000000-0000-4000-8000-0000000000a1',4),('R2','a8000000-0000-4000-8000-0000000000a2',3),('R3','a8000000-0000-4000-8000-0000000000a3',0),
 ('R4','a8000000-0000-4000-8000-0000000000a4',15),('R5','a8000000-0000-4000-8000-0000000000a5',3),
 ('I1','a8000000-0000-4000-8000-0000000000b1',8),('I2','a8000000-0000-4000-8000-0000000000b2',24),('I3','a8000000-0000-4000-8000-0000000000b3',31),('I4','a8000000-0000-4000-8000-0000000000b4',8);
insert into public.spry_clients(id,name,retention_hold) select id,'TEST deletion emails '||k,k='R5' from fx;
insert into public.spry_assessments(client_id,answers,status,updated_at,autosave_deleted_at)
 select id,case when k='I3' then '{}'::jsonb else '{"x":"TEST answer"}'::jsonb end,case when k like 'R%' then 'published' when k='I4' then 'submitted' else 'intake' end,
  now()-make_interval(days=>days),case when k='I3' then now()-interval '1 hour' end from fx;
insert into public.spry_assessment_publications(client_id,report,report_sha256,published_at)
 select id,'TEST delivered Blueprint',repeat('a',64),case when k='R3' then now()-interval '1 minute' else now()-make_interval(days=>days) end from fx where k like 'R%';
insert into public.spry_download_receipts(client_id,first_at,latest_at) select id,now()-interval '1 day',now()-interval '1 day' from fx where k='R2';
insert into public.spry_contacts(id,client_id,email,name,source)
 select ('a8000000-0000-4000-8000-0000000001'||substr(id::text,35,2))::uuid,id,'test-'||lower(k)||'@example.invalid','TEST '||k,'test' from fx;
insert into public.spry_orders(id,contact_id,kind,amount,status,paid_at)
 select ('a8000000-0000-4000-8000-0000000002'||substr(id::text,35,2))::uuid,('a8000000-0000-4000-8000-0000000001'||substr(id::text,35,2))::uuid,'assessment',150000,'paid',now()-interval '40 days' from fx;
set local session_replication_role=origin;
grant select on fx to service_role;
set local role service_role;
do $$ declare got text[]; begin
 select array_agg(f.k||'/'||e.kind order by f.k,e.kind) into got from public.spry_lifecycle_eligible e
  join public.spry_contacts c on c.id=e.contact_id join fx f on f.id=c.client_id
  where e.kind in ('files_reminder_daily','intake_autosave_reminder','intake_autosave_deleted');
 if got is distinct from array['I1/intake_autosave_reminder','I2/intake_autosave_reminder','I3/intake_autosave_deleted','R1/files_reminder_daily'] then raise exception 'eligible set wrong: %',got; end if;
 if not exists(select 1 from public.spry_lifecycle_eligible e join public.spry_contacts c on c.id=e.contact_id join fx f on f.id=c.client_id
   where f.k='I2' and e.dedupe_key like '%:23') then raise exception 'I2 should get the day-23 reminder, not day 7'; end if;
 if not exists(select 1 from public.spry_lifecycle_eligible e where e.kind='files_reminder_daily' and e.dedupe_key like '%:'||to_char(timezone('America/Chicago',now()),'YYYY-MM-DD')) then raise exception 'reminder key is not per Central day'; end if;
end $$;
reset role;
do $$ begin if has_table_privilege('authenticated','public.spry_files_reminder_eligible','select') or has_table_privilege('anon','public.spry_intake_autosave_eligible','select') then raise exception 'privileges too wide'; end if; end $$;
rollback;
