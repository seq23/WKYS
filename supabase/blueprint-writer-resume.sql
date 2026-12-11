-- Blueprint writer resume and daily-cap wait (WKYS follow-ups (a) and (b), 10 Dec 2026). Apply after blueprint-writer-room.sql.
-- (a) The scheduler's business lane aborts its request at 870 s (scheduler/worker.mjs), which ends the Pages Function in the
--     middle of a long write; the lease then expired and the next attempt wrote the whole Blueprint again (every call paid
--     twice). Now every finished paid step (research, research analysis, the shared call, each workflow part, the finishing
--     call) is saved per job in spry_blueprint_writer_steps, lease-bound and service_role only, and a write that cannot
--     finish inside one run pauses (WRITER_RESUME) and resumes on the next run from the saved steps: no step is paid twice.
-- (b) When the rolling daily AI budget refuses a call (spry_reserve_assessment_provider), the job records it
--     (cap_blocked_attempt) and waits an hour for the window to free (AI_DAILY_CAP_WAIT), instead of failing.
-- A pause is a free attempt: writer_pauses and cap_waits (at most 30, more than a full rolling day) raise the attempt
-- ceiling by one each, so the 3 real attempts (retry allowance) are unchanged. A job keeps resuming until it has spent
-- WRITER_CEILING_MS (60 minutes) of run time across its paused attempts (her words 11 Dec 2026: "I'm not comfortable with
-- us timing out at all really but i understand we can't let things get stuck i think it should be something Astronomical
-- like 60 min"); there, or at the 20-pause loop guard, it is HELD (WRITER_CEILING): never claimed again, never failed (so
-- no failure reaches the client), and the owner gets an urgent alert. Run time is measured by the database's own clock
-- from the moment an attempt starts (attempt_began_at), never sent by the caller. A writer pause needs progress in
-- the attempt (a step saved) or no model call in it; a cap wait needs the database's own record of the refusal in the
-- attempt, so a caller cannot forge either. The per-call, per-attempt, per-job, per-Blueprint and daily caps are unchanged.
-- Saved steps are client text: deleted when the job ends (done, failed or skipped) and with the job.
-- Additive and re-runnable: new columns, one table, three functions, one trigger and three widened attempt bounds; the four existing functions change
-- in place (pg_get_functiondef), each old text exactly once, already-applied text skipped, anything else rolls back.
begin;
alter table public.spry_automation_jobs add column if not exists writer_pauses integer not null default 0 check(writer_pauses between 0 and 20);
alter table public.spry_automation_jobs add column if not exists writer_ms bigint not null default 0 check(writer_ms>=0);
alter table public.spry_automation_jobs add column if not exists attempt_began_at timestamptz;
alter table public.spry_automation_jobs add column if not exists cap_waits integer not null default 0 check(cap_waits between 0 and 30);
alter table public.spry_automation_jobs add column if not exists cap_blocked_attempt integer;
-- A job now runs at most 53 attempts (3 real + 20 writer pauses + 30 cap waits): the attempt-numbered rows (reservations,
-- research snapshots) and the attempt history (one entry per attempt, a pause included) hold that many, no more.
alter table public.spry_ai_reservations drop constraint if exists spry_ai_reservations_assessment_attempt_check;
alter table public.spry_ai_reservations add constraint spry_ai_reservations_assessment_attempt_check check(assessment_attempt between 1 and 53);
alter table public.spry_assessment_research_snapshots drop constraint if exists spry_assessment_research_snapshots_attempt_check;
alter table public.spry_assessment_research_snapshots add constraint spry_assessment_research_snapshots_attempt_check check(attempt between 1 and 53);
alter table public.spry_automation_jobs drop constraint if exists spry_automation_jobs_attempt_history_check;
alter table public.spry_automation_jobs add constraint spry_automation_jobs_attempt_history_check check(jsonb_typeof(attempt_history)='array' and jsonb_array_length(attempt_history)<=53);
create table if not exists public.spry_blueprint_writer_steps(
 job_id uuid primary key references public.spry_automation_jobs(id) on delete cascade,
 steps jsonb not null default '{}'::jsonb check(jsonb_typeof(steps)='object'),
 saved_attempt integer not null,
 updated_at timestamptz not null default now()
);
alter table public.spry_blueprint_writer_steps enable row level security;
revoke all on public.spry_blueprint_writer_steps from public,anon,authenticated;

-- One finished step, keyed by name; sha256 binds it to the exact writer input (a changed intake or rule set never reuses it).
create or replace function public.spry_save_writer_step(p_job uuid,p_lease uuid,p_key text,p_sha text,p_doc jsonb) returns boolean language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;begin
 if p_key is null or p_key!~'^(plan_date|research|analysis|shared|finish|draft:[0-2]|part:W[0-9]{1,2}(,W[0-9]{1,2}){0,3})$' or p_sha is null or p_sha!~'^[0-9a-f]{64}$' or p_doc is null or octet_length(p_doc::text)>2000000 then return false;end if;
 select * into j from public.spry_automation_jobs where id=p_job for update;
 if not found or j.kind<>'assessment_draft' or j.dedupe_key not like 'draft-v2:%' or j.state<>'running' or not j.attempt_started or p_lease is null or j.lease_id is distinct from p_lease or j.lease_until<=clock_timestamp() then return false;end if;
 insert into public.spry_blueprint_writer_steps(job_id,steps,saved_attempt) values(j.id,jsonb_build_object(p_key,jsonb_build_object('sha',p_sha,'doc',p_doc)),j.attempts)
 on conflict(job_id) do update set steps=public.spry_blueprint_writer_steps.steps||excluded.steps,saved_attempt=excluded.saved_attempt,updated_at=now();
 return true;
end $$;

-- The saved steps of the running attempt's job ('{}' when none); null when the lease is not held.
create or replace function public.spry_writer_checkpoint(p_job uuid,p_lease uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;s jsonb;begin
 select * into j from public.spry_automation_jobs where id=p_job;
 if not found or j.kind<>'assessment_draft' or j.state<>'running' or not j.attempt_started or p_lease is null or j.lease_id is distinct from p_lease or j.lease_until<=clock_timestamp() then return null;end if;
 select steps into s from public.spry_blueprint_writer_steps where job_id=j.id;
 return coalesce(s,'{}'::jsonb);
end $$;

-- When an attempt starts (spry_begin_assessment_job sets attempt_started), by the database's clock.
create or replace function public.spry_attempt_began() returns trigger language plpgsql security invoker set search_path='' as $$begin
 if new.attempt_started and not coalesce(old.attempt_started,false) then new.attempt_began_at:=clock_timestamp();end if;return new;end $$;
drop trigger if exists spry_attempt_began on public.spry_automation_jobs;
create trigger spry_attempt_began before update of attempt_started on public.spry_automation_jobs for each row execute function public.spry_attempt_began();

-- Requeue without spending the retry allowance ('queued'); hold at the writer ceiling ('held'); 'refused' sends the caller
-- to the normal finish.
create or replace function public.spry_pause_assessment_job(p_job uuid,p_lease uuid,p_reason text) returns text language plpgsql security invoker set search_path='' as $$
declare j public.spry_automation_jobs%rowtype;ok boolean;spent bigint;
 WRITER_CEILING_MS constant bigint:=60*60*1000;WRITER_PAUSE_GUARD constant integer:=20;begin
 if p_reason is null or p_reason not in ('WRITER_RESUME','AI_DAILY_CAP_WAIT') then return 'refused';end if;
 select * into j from public.spry_automation_jobs where id=p_job for update;
 if not found or j.kind<>'assessment_draft' or j.dedupe_key not like 'draft-v2:%' or j.state<>'running' or not j.attempt_started or p_lease is null or j.lease_id is distinct from p_lease or j.lease_until<=clock_timestamp() then return 'lease_lost';end if;
 if p_reason='WRITER_RESUME' then
  ok:=exists(select 1 from public.spry_blueprint_writer_steps s where s.job_id=j.id and s.saved_attempt=j.attempts)
   or not exists(select 1 from public.spry_ai_reservations r where r.assessment_job_id=j.id and r.assessment_attempt=j.attempts and r.provider in ('openai','anthropic','gemini'));
  if not ok then return 'refused';end if;
  spent:=j.writer_ms+greatest(0,floor(extract(epoch from clock_timestamp()-coalesce(j.attempt_began_at,clock_timestamp()))*1000))::bigint;
  if spent>=WRITER_CEILING_MS or j.writer_pauses>=WRITER_PAUSE_GUARD then
   update public.spry_automation_jobs set state='queued',error_code='WRITER_CEILING',writer_ms=spent,available_at='infinity',
    lease_id=null,lease_until=null,attempt_started=false,updated_at=now(),
    attempt_history=attempt_history||jsonb_build_array(jsonb_build_object('attempt',j.attempts,'state','held','code','WRITER_CEILING','writer_ms',spent,'at',clock_timestamp(),'findings','[]'::jsonb))
   where id=j.id;
   insert into public.spry_wl_notifications(event_key,category,target) values('blueprint-urgent:held:'||j.id::text||':'||j.attempts,'blueprint_urgent',j.id) on conflict(event_key) do nothing;
   return 'held';
  end if;
 else
  ok:=j.cap_waits<30 and j.cap_blocked_attempt is not distinct from j.attempts;
 end if;
 if not ok then return 'refused';end if;
 update public.spry_automation_jobs set state='queued',error_code=p_reason,
  writer_pauses=writer_pauses+case when p_reason='WRITER_RESUME' then 1 else 0 end,writer_ms=coalesce(spent,writer_ms),
  cap_waits=cap_waits+case when p_reason='AI_DAILY_CAP_WAIT' then 1 else 0 end,
  available_at=clock_timestamp()+case when p_reason='AI_DAILY_CAP_WAIT' then interval '1 hour' else interval '0 seconds' end,
  lease_id=null,lease_until=null,attempt_started=false,updated_at=now(),
  attempt_history=attempt_history||jsonb_build_array(jsonb_build_object('attempt',j.attempts,'state','paused','code',p_reason,'at',clock_timestamp(),'findings','[]'::jsonb))
 where id=j.id;
 return 'queued';
end $$;

create or replace function public.spry_writer_steps_cleanup() returns trigger language plpgsql security invoker set search_path='' as $$begin
 delete from public.spry_blueprint_writer_steps where job_id=new.id;return null;end $$;
drop trigger if exists spry_writer_steps_cleanup on public.spry_automation_jobs;
create trigger spry_writer_steps_cleanup after update of state on public.spry_automation_jobs for each row
 when (new.state in ('done','failed','skipped') and old.state is distinct from new.state) execute function public.spry_writer_steps_cleanup();

create temp table resume_swaps(sig text not null,old_text text not null,new_text text not null) on commit drop;
insert into resume_swaps values
 ('public.spry_blueprint_urgent_details(uuid,uuid)',$s$if kind in ('failed','stalled') then$s$,$s$if kind in ('failed','stalled','held') then$s$),
 ('public.spry_claim_job()',$s$attempts<3 and ai_calls<30$s$,$s$attempts<3+writer_pauses+cap_waits and ai_calls<30$s$),
 ('public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb)',$s$j.attempts<3 and j.ai_calls<30$s$,$s$j.attempts<3+j.writer_pauses+j.cap_waits and j.ai_calls<30$s$),
 ('public.spry_queue_assessment_draft(uuid,uuid)',$s$j.attempts>=3 or j.ai_calls>=30$s$,$s$j.attempts>=3+j.writer_pauses+j.cap_waits or j.ai_calls>=30$s$),
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',$s$j.attempts not between 1 and 3 then$s$,$s$j.attempts not between 1 and 3+j.writer_pauses+j.cap_waits then$s$),
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',
  $s$if cost>cfg.daily_microusd-used then return null;end if;$s$,
  $s$if cost>cfg.daily_microusd-used then if p_job is not null then update public.spry_automation_jobs set cap_blocked_attempt=j.attempts where id=p_job;end if;return null;end if;$s$);
do $migration$
declare fsig text;def text;s record;hits integer;changed boolean;
begin
 for fsig in select distinct v.sig from resume_swaps v loop
  def:=pg_get_functiondef(to_regprocedure(fsig));changed:=false;
  if def is null then raise exception 'blueprint-writer-resume: function % not found',fsig;end if;
  for s in select v.old_text,v.new_text from resume_swaps v where v.sig=fsig loop
   if position(s.new_text in def)>0 then continue;end if; -- already applied
   hits:=(length(def)-length(replace(def,s.old_text,'')))/length(s.old_text);
   if hits<>1 then raise exception 'blueprint-writer-resume: % has % copies of %',fsig,hits,s.old_text;end if;
   def:=replace(def,s.old_text,s.new_text);changed:=true;
  end loop;
  if changed then execute def;end if;
 end loop;
end $migration$;

revoke all on function public.spry_save_writer_step(uuid,uuid,text,text,jsonb),public.spry_writer_checkpoint(uuid,uuid),public.spry_pause_assessment_job(uuid,uuid,text),public.spry_writer_steps_cleanup(),public.spry_attempt_began() from public,anon,authenticated;
grant execute on function public.spry_save_writer_step(uuid,uuid,text,text,jsonb),public.spry_writer_checkpoint(uuid,uuid),public.spry_pause_assessment_job(uuid,uuid,text) to service_role;
grant select,insert,update,delete on public.spry_blueprint_writer_steps to service_role;
commit;
