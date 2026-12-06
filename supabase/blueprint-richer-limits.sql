-- Thick Blueprints (her rulings 5 Dec 2026: every listed workflow gets its own full plan, at most 15; past 15 the rest
-- are ranked in a short list). Required before the split writer runs on a real Blueprint.
-- Additive and re-runnable: loosens limits inside seven functions and three check constraints. No table, row or grant
-- on existing data changes. Each function is read from the live database (pg_get_functiondef), each change below is
-- applied only where its old text occurs exactly once, and the whole file rolls back if any does not match.
-- 1. spry_reserve_assessment_provider: the split writer makes one 'generation' call plus up to five
--    'generation_part' calls per attempt, and up to two 'repair' calls (one for the writer, one for admission or
--    review); every other purpose stays once per attempt. Per-attempt AI calls 10 -> 14, per-job 30 -> 42
--    (spry_reserve_ai_cloudflare_fallback gets the same two caps).
-- 2. Retry gates (spry_claim_job, spry_finish_assessment_job, spry_queue_assessment_draft): ai_calls 12 -> 30, so
--    an attempt that used up to 14 calls can still be retried.
-- 3. Size limits (report 45,000 -> 340,000 characters; structured export 200,000 -> 1,000,000 bytes), the same
--    numbers as server/blueprint-limits.mjs (REPORT_MAX, EXPORT_MAX).
begin;
create temp table richer_swaps(sig text not null,old_text text not null,new_text text not null) on commit drop;
insert into richer_swaps values
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',
  $s$p_purpose not in ('generation','draft_review','repair','repair_review','research_analysis') or j.attempt_ai_calls>=10 or j.ai_calls>=30 or exists(select 1 from public.spry_ai_reservations r where r.assessment_job_id=j.id and r.assessment_attempt=j.attempts and r.purpose=p_purpose))$s$,
  $s$p_purpose not in ('generation','generation_part','draft_review','repair','repair_review','research_analysis') or j.attempt_ai_calls>=14 or j.ai_calls>=42 or (select count(*) from public.spry_ai_reservations r where r.assessment_job_id=j.id and r.assessment_attempt=j.attempts and r.purpose=p_purpose)>=case p_purpose when 'generation_part' then 5 when 'repair' then 2 else 1 end)$s$),
 ('public.spry_reserve_ai_cloudflare_fallback(uuid,text,bigint,bigint,uuid)',$s$j.attempt_ai_calls>=10 or j.ai_calls>=30$s$,$s$j.attempt_ai_calls>=14 or j.ai_calls>=42$s$),
 ('public.spry_claim_job()',$s$attempts<3 and ai_calls<12$s$,$s$attempts<3 and ai_calls<30$s$),
 ('public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb)',$s$length(p_report) not between 100 and 45000$s$,$s$length(p_report) not between 100 and 340000$s$),
 ('public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb)',$s$j.attempts<3 and j.ai_calls<12$s$,$s$j.attempts<3 and j.ai_calls<30$s$),
 ('public.spry_queue_assessment_draft(uuid,uuid)',$s$j.attempts>=3 or j.ai_calls>=12$s$,$s$j.attempts>=3 or j.ai_calls>=30$s$),
 ('public.spry_publish_assessment_v2(uuid,integer,text,text,boolean,uuid,uuid,uuid,jsonb)',$s$length(p_report) not between 100 and 45000$s$,$s$length(p_report) not between 100 and 340000$s$),
 ('public.spry_publish_assessment_v2(uuid,integer,text,text,boolean,uuid,uuid,uuid,jsonb)',$s$octet_length(p_export::text)>200000$s$,$s$octet_length(p_export::text)>1000000$s$),
 ('public.spry_record_bound_publication_review(uuid,text,text,boolean,jsonb,uuid,jsonb)',$s$octet_length(p_export::text)>200000$s$,$s$octet_length(p_export::text)>1000000$s$),
 ('public.spry_blueprint_save_revision(uuid,integer,text,jsonb,text,text)',$s$length(p_report) not between 100 and 45000$s$,$s$length(p_report) not between 100 and 340000$s$),
 ('public.spry_blueprint_save_revision(uuid,integer,text,jsonb,text,text)',$s$octet_length(p_export::text)>200000$s$,$s$octet_length(p_export::text)>1000000$s$);
do $migration$
declare
 fsig text;def text;s record;hits integer;c record;
begin
 for fsig in select distinct v.sig from richer_swaps v loop
  def:=pg_get_functiondef(to_regprocedure(fsig));
  if def is null then raise exception 'blueprint-richer-limits: function % not found',fsig;end if;
  for s in select v.old_text,v.new_text from richer_swaps v where v.sig=fsig loop
   hits:=(length(def)-length(replace(def,s.old_text,'')))/length(s.old_text);
   if hits=0 and position(s.new_text in def)>0 then continue;end if; -- already applied
   if hits<>1 then raise exception 'blueprint-richer-limits: % has % copies of %',fsig,hits,s.old_text;end if;
   def:=replace(def,s.old_text,s.new_text);
  end loop;
  execute def;
 end loop;
 -- Check constraints that carry the old size limits (named by PostgreSQL, so found by their definition).
 for c in select t.relname,k.conname,pg_get_constraintdef(k.oid) d from pg_constraint k join pg_class t on t.oid=k.conrelid join pg_namespace n on n.oid=t.relnamespace
  where n.nspname='public' and k.contype='c' and (
   (t.relname='spry_blueprint_revisions' and pg_get_constraintdef(k.oid) like '%length(report)%45000%')
   or (t.relname in ('spry_assessment_publications','spry_publication_review_bindings') and pg_get_constraintdef(k.oid) like '%octet_length((export_json)::text)%200000%')
   or (t.relname='spry_automation_jobs' and k.conname='spry_automation_jobs_attempt_ai_calls_check' and pg_get_constraintdef(k.oid) like '%attempt_ai_calls <= 10)%')) loop
  execute format('alter table public.%I drop constraint %I',c.relname,c.conname);
  execute format('alter table public.%I add constraint %I %s',c.relname,c.conname,
   replace(replace(replace(c.d,'45000','340000'),'200000','1000000'),'<= 10)','<= 14)'));
 end loop;
end $migration$;
commit;
