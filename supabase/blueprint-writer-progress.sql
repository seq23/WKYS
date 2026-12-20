-- WKYS: a Blueprint draft is held by NO PROGRESS, not by minutes (her ask 20 Dec 2026: the 60-minute writer ceiling of
-- blueprint-writer-resume.sql held a draft that was still saving a new writer step every run).
-- spry_pause_assessment_job held at WRITER_CEILING once a job had spent 60 minutes of run time across its paused runs, or
-- at 20 pauses. Now a WRITER_RESUME pause holds (still WRITER_CEILING, still alerted, steps kept, never failed) only when
-- this run saved NO new writer step, or at the unchanged 20-pause loop guard. A run that saved a step resumes next run,
-- however long the job has been writing. Hard backstops that do not move: the 20-pause guard, the 30 AI calls a job may make
-- (spry_claim_job, spry_reserve_assessment_provider; held and alerted as AI_CALLS_CAP by blueprint-ai-calls-cap-hold.sql),
-- the per-Blueprint and daily AI budgets. The per-Blueprint spend worst case is computed from those call caps (server/
-- blueprint-spend.mjs), not from minutes, so it does not change.
-- Additive and re-runnable: the function is read from the live database (pg_get_functiondef) and edited by exact text;
-- already applied is a no-op; missing text rolls the whole file back. One schema_version row. No row changes.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
do $$
declare d text; n text; p regprocedure;
 swaps text[][]:=array[
  array[$q$ WRITER_CEILING_MS constant bigint:=60*60*1000;WRITER_PAUSE_GUARD constant integer:=20;begin$q$,$q$ WRITER_PAUSE_GUARD constant integer:=20;begin$q$],
  array[$q$if spent>=WRITER_CEILING_MS or j.writer_pauses>=WRITER_PAUSE_GUARD then$q$,$q$if not exists(select 1 from public.spry_blueprint_writer_steps s where s.job_id=j.id and s.saved_attempt=j.attempts) or j.writer_pauses>=WRITER_PAUSE_GUARD then$q$]];
begin
 select oid::regprocedure into p from pg_proc where pronamespace='public'::regnamespace and proname='spry_pause_assessment_job';
 if p is null then raise exception 'blueprint-writer-progress: spry_pause_assessment_job missing';end if;
 d:=pg_get_functiondef(p); n:=d;
 for i in 1..array_length(swaps,1) loop
  if position(swaps[i][2] in n)>0 then continue;end if;
  if position(swaps[i][1] in n)=0 then raise exception 'blueprint-writer-progress: spry_pause_assessment_job lacks %',swaps[i][1];end if;
  n:=replace(n,swaps[i][1],swaps[i][2]);
 end loop;
 if n<>d then execute n;end if;
end $$;
insert into public.spry_schema_version(migration) values('blueprint-writer-progress') on conflict do nothing;
commit;
