begin;
-- PD41 / design line 354 (frozen v7): the trade research pre-step's two retries, 15 minutes apart, inside the job.
-- WRITTEN, NOT APPLIED: runs on the live database only after her AUTHORIZE line. Until then server/automation.mjs
-- tradePreStep keeps working without it: the 'trade_research' step is not saved and the RESEARCH_RETRY pause is
-- 'refused', so the draft goes on at once without the missing rows and render_records flags it for the founder.
-- Changes (text swaps on functions from blueprint-writer-resume.sql; each swap must match exactly once or the migration
-- stops; already-applied swaps are skipped):
--   spry_save_writer_step      also saves the 'trade_research', 'growth' and 'sponsor' steps (growth and sponsor were
--                              refused before, so those two paid calls were repeated after a pause).
--   spry_pause_assessment_job  a new reason RESEARCH_RETRY: requeues the job 15 minutes later, at most twice per job
--                              (counted from attempt_history), as a free attempt (writer_pauses + 1, like WRITER_RESUME).
-- Additive only: no table, column or row is dropped or altered.
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());

create temp table research_swaps(sig text not null,old_text text not null,new_text text not null) on commit drop;
insert into research_swaps values
 ('public.spry_save_writer_step(uuid,uuid,text,text,jsonb)',$s$^(plan_date|research|analysis|shared|finish|draft:[0-2]|$s$,$s$^(plan_date|research|analysis|shared|finish|growth|sponsor|trade_research|draft:[0-2]|$s$),
 ('public.spry_pause_assessment_job(uuid,uuid,text)',$s$p_reason not in ('WRITER_RESUME','AI_DAILY_CAP_WAIT')$s$,$s$p_reason not in ('WRITER_RESUME','AI_DAILY_CAP_WAIT','RESEARCH_RETRY')$s$),
 ('public.spry_pause_assessment_job(uuid,uuid,text)',$s$ else
  ok:=j.cap_waits<30$s$,$s$ elsif p_reason='RESEARCH_RETRY' then
  ok:=(select count(*) from jsonb_array_elements(coalesce(j.attempt_history,'[]'::jsonb)) e where e->>'code'='RESEARCH_RETRY')<2;
 else
  ok:=j.cap_waits<30$s$),
 ('public.spry_pause_assessment_job(uuid,uuid,text)',$s$writer_pauses=writer_pauses+case when p_reason='WRITER_RESUME' then 1$s$,$s$writer_pauses=writer_pauses+case when p_reason in ('WRITER_RESUME','RESEARCH_RETRY') then 1$s$),
 ('public.spry_pause_assessment_job(uuid,uuid,text)',$s$case when p_reason='AI_DAILY_CAP_WAIT' then interval '1 hour' else$s$,$s$case when p_reason='AI_DAILY_CAP_WAIT' then interval '1 hour' when p_reason='RESEARCH_RETRY' then interval '15 minutes' else$s$);

do $migration$
declare fsig text;def text;s record;hits integer;changed boolean;begin
 for fsig in select distinct sig from research_swaps loop
  def:=pg_get_functiondef(to_regprocedure(fsig));changed:=false;
  if def is null then raise exception 'trade-research-retry: function % not found',fsig;end if;
  for s in select v.old_text,v.new_text from research_swaps v where v.sig=fsig loop
   if position(s.new_text in def)>0 then continue;end if; -- already applied
   hits:=(length(def)-length(replace(def,s.old_text,'')))/length(s.old_text);
   if hits<>1 then raise exception 'trade-research-retry: % has % copies of %',fsig,hits,s.old_text;end if;
   def:=replace(def,s.old_text,s.new_text);changed:=true;
  end loop;
  if changed then execute def;end if;
 end loop;
end $migration$;

insert into public.spry_schema_version(migration) values('trade_research_retry_v7') on conflict do nothing;
commit;
