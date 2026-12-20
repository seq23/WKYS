-- WKYS: a Blueprint draft that has used its 30 AI calls is HELD with a named code and the founder is alerted, the way
-- WRITER_CEILING holds one (her ask 20 Dec 2026). Before this, a pause (WRITER_RESUME or AI_DAILY_CAP_WAIT) at 30 calls
-- queued the job again, the claim query (ai_calls<30) never picked it up, and it sat silent: no failure, no alarm.
-- Held means: state queued, error_code AI_CALLS_CAP, available_at infinity, an attempt_history 'held' entry, and one
-- owner alert (blueprint-urgent:held:<job>:<attempts>). Saved writer steps stay. Nothing is failed, so the client is told
-- nothing. Raising the cap is a separate decision (spry_queue_assessment_draft still refuses 30 calls).
-- Additive and re-runnable: spry_claim_job is read from the live database (pg_get_functiondef) and edited by exact
-- text; already applied is a no-op; missing anchor text rolls the whole file back. One schema_version row. No row changes.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
do $$
declare d text; n text; p regprocedure;
 anchor text:=$q$ if coalesce((select paused from public.spry_automation_settings where id),true) then return;end if;$q$;
 sweep text:=$q$ for j in select * from public.spry_automation_jobs where kind='assessment_draft' and dedupe_key like 'draft-v2:%' and state='queued' and ai_calls>=30 and available_at<>'infinity' order by id limit 20 for update skip locked loop
  update public.spry_automation_jobs set error_code='AI_CALLS_CAP',available_at='infinity',updated_at=now(),
   attempt_history=attempt_history||jsonb_build_array(jsonb_build_object('attempt',j.attempts,'state','held','code','AI_CALLS_CAP','ai_calls',j.ai_calls,'at',clock_timestamp(),'findings','[]'::jsonb)) where id=j.id;
  insert into public.spry_wl_notifications(event_key,category,target) values('blueprint-urgent:held:'||j.id::text||':'||j.attempts,'blueprint_urgent',j.id) on conflict(event_key) do nothing;
 end loop;$q$;
begin
 select oid::regprocedure into p from pg_proc where pronamespace='public'::regnamespace and proname='spry_claim_job';
 if p is null then raise exception 'blueprint-ai-calls-cap-hold: spry_claim_job missing';end if;
 d:=pg_get_functiondef(p);
 if position('''AI_CALLS_CAP''' in d)>0 then return;end if;
 if (length(d)-length(replace(d,anchor,'')))<>length(anchor) then raise exception 'blueprint-ai-calls-cap-hold: spry_claim_job lacks the pause check exactly once';end if;
 n:=replace(d,anchor,sweep||chr(10)||anchor);
 execute n;
end $$;
insert into public.spry_schema_version(migration) values('blueprint-ai-calls-cap-hold') on conflict do nothing;
commit;
