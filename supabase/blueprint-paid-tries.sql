-- WKYS: only a Blueprint try that spent AI money counts against its 3 tries (her yes 19 Dec 2026: "yes count on tries
-- that spend ai money"). Found on her live TEST100 order: two tries died at $0 on setup faults (a revision mismatch and a
-- $0 research budget), the job stopped as failed and only a founder requeue saved it.
-- A try that ended with no paid reservation (spry_ai_reservations for this job and attempt) is free: it does not count
-- and it is queued again (2 then 10 minutes apart), up to 6 free tries, after which it fails to the founder as before.
-- A try that spent money counts exactly as before; done, skipped (eligibility changed) and the $100 per-Blueprint cap
-- are unchanged.
-- Additive and re-runnable: one new column (default 0); each function is read from the live database
-- (pg_get_functiondef) and edited by exact text; already applied is a no-op; a function whose text is missing rolls the
-- whole file back. One schema_version row. No row changes.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
alter table public.spry_automation_jobs add column if not exists free_tries integer not null default 0;
do $$
declare d text; n text; p regprocedure; f text; pair text[];
 swaps jsonb:=jsonb_build_object(
  'spry_reserve_assessment_provider',jsonb_build_array(jsonb_build_array('3+j.writer_pauses+j.cap_waits then','3+j.writer_pauses+j.cap_waits+j.free_tries then')),
  'spry_queue_assessment_draft',jsonb_build_array(jsonb_build_array('j.attempts>=3+j.writer_pauses+j.cap_waits or','j.attempts>=3+j.writer_pauses+j.cap_waits+j.free_tries or')),
  'spry_claim_job',jsonb_build_array(jsonb_build_array('attempts<3+writer_pauses+cap_waits and','attempts<3+writer_pauses+cap_waits+free_tries and')),
  'spry_finish_assessment_job',jsonb_build_array(
   jsonb_build_array('cur_state text;begin','cur_state text;is_free boolean:=false;begin'),
   jsonb_build_array(' v:=p_outcome;code:=p_code;',' v:=p_outcome;code:=p_code;'||chr(10)||' is_free:=p_outcome not in (''done'',''skipped'') and j.free_tries<6 and not exists(select 1 from public.spry_ai_reservations r where r.assessment_job_id=j.id and r.assessment_attempt=j.attempts);'),
   jsonb_build_array('if j.attempts<3+j.writer_pauses+j.cap_waits and j.ai_calls<30 then','if j.attempts<3+j.writer_pauses+j.cap_waits+j.free_tries+(case when is_free then 1 else 0 end) and j.ai_calls<30 then'),
   jsonb_build_array(' flagged:=(v=''failed''',' if v=''failed'' and is_free and j.ai_calls<30 and coalesce(eligible,false) then v:=''queued'';end if;'||chr(10)||' flagged:=(v=''failed'''),
   jsonb_build_array('lease_id=null,lease_until=null,attempt_started=false,','lease_id=null,lease_until=null,attempt_started=false,free_tries=free_tries+case when is_free and v=''queued'' then 1 else 0 end,'),
   jsonb_build_array('''findings'',p_findings))','''findings'',p_findings,''free'',is_free))')));
begin
 for f in select jsonb_object_keys(swaps) loop
  select oid::regprocedure into p from pg_proc where pronamespace='public'::regnamespace and proname=f;
  if p is null then raise exception 'blueprint-paid-tries: % missing',f; end if;
  d:=pg_get_functiondef(p); n:=d;
  for pair in select array[x->>0,x->>1] from jsonb_array_elements(swaps->f) x loop
   if position(pair[2] in n)>0 then continue; end if;
   if position(pair[1] in n)=0 then raise exception 'blueprint-paid-tries: % lacks %',f,pair[1]; end if;
   n:=replace(n,pair[1],pair[2]);
  end loop;
  if n<>d then execute n; end if;
 end loop;
end $$;
insert into public.spry_schema_version(migration) values('blueprint-paid-tries') on conflict do nothing;
commit;
