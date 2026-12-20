-- WKYS: a Blueprint draft is never stopped or held for its AI call count (her words 20 Dec 2026: "no we need to raise it to
-- much higher in code or leave it unlimited in code i dont want cost to block a blueprint"). The founder is alerted instead
-- (blueprint-watch-alerts.sql: calls-over, cost-over, margin-low). The $1,000 database budget stays the only stop.
-- This removes #239's AI_CALLS_CAP hold sweep from spry_claim_job and lifts every per-job ai_calls limit (30 and 42) to a
-- number no job reaches, and the table's own check (ai_calls between 0 and 30) becomes ai_calls>=0. The per-attempt limit (attempt_ai_calls) is NOT touched: one attempt stays bounded.
-- Additive and re-runnable: each function is read from the live database (pg_get_functiondef) and rewritten by pattern;
-- already applied is a no-op. If any per-job limit remains, or the hold sweep remains, the whole file rolls back.
-- No row changes: jobs already held as AI_CALLS_CAP stay held until the founder retries them from the console.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
do $$
declare p record;d text;n text;changed integer:=0;left_over integer;
 sweep text:=$q$ for j in select * from public.spry_automation_jobs where kind='assessment_draft' and dedupe_key like 'draft-v2:%' and state='queued' and ai_calls>=30 and available_at<>'infinity' order by id limit 20 for update skip locked loop
  update public.spry_automation_jobs set error_code='AI_CALLS_CAP',available_at='infinity',updated_at=now(),
   attempt_history=attempt_history||jsonb_build_array(jsonb_build_object('attempt',j.attempts,'state','held','code','AI_CALLS_CAP','ai_calls',j.ai_calls,'at',clock_timestamp(),'findings','[]'::jsonb)) where id=j.id;
  insert into public.spry_wl_notifications(event_key,category,target) values('blueprint-urgent:held:'||j.id::text||':'||j.attempts,'blueprint_urgent',j.id) on conflict(event_key) do nothing;
 end loop;$q$;
 pat text:='\mai_calls\s*(>=|<)\s*(30|42)\M';
begin
 for p in select oid,proname from pg_proc where pronamespace='public'::regnamespace and prokind='f' loop
  d:=pg_get_functiondef(p.oid);
  n:=d;
  if p.proname='spry_claim_job' and position('''AI_CALLS_CAP''' in n)>0 then
   if (length(n)-length(replace(n,sweep||chr(10),'')))<>length(sweep||chr(10)) then raise exception 'blueprint-no-call-cap: the AI_CALLS_CAP hold is in spry_claim_job but not exactly as #239 wrote it';end if;
   n:=replace(n,sweep||chr(10),'');
  end if;
  n:=regexp_replace(n,pat,'ai_calls\1 1000000','g');
  if n is distinct from d then execute n;changed:=changed+1;end if;
 end loop;
 select count(*) into left_over from pg_proc where pronamespace='public'::regnamespace and prokind='f' and pg_get_functiondef(oid) ~ pat;
 if left_over>0 then raise exception 'blueprint-no-call-cap: % functions still carry a per-job ai_calls limit',left_over;end if;
 if exists(select 1 from pg_proc where pronamespace='public'::regnamespace and proname='spry_claim_job' and pg_get_functiondef(oid) like '%''AI_CALLS_CAP''%') then raise exception 'blueprint-no-call-cap: spry_claim_job still holds at the cap';end if;
end $$;
-- The table itself also refused a 31st call (check ai_calls between 0 and 30, p1-4a): lift it to a plain non-negative count.
alter table public.spry_automation_jobs drop constraint if exists spry_automation_jobs_ai_calls_check;
alter table public.spry_automation_jobs add constraint spry_automation_jobs_ai_calls_check check(ai_calls>=0);
insert into public.spry_schema_version(migration) values('blueprint-no-call-cap') on conflict do nothing;
commit;
