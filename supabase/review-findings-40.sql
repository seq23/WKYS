-- The stored review keeps every finding (26 Dec 2026). The independent review allows 40 findings
-- (server/assessment-review.mjs REVIEW_FINDINGS_MAX); the database kept 12 in 16,000 bytes, so a review with 13 had no
-- receipt and a held draft showed the founder 12 flags at most. Raised: 40 findings, 256,000 bytes, a review text of
-- 128,000 characters (server/review-storage.mjs FULL; the code works before and after this runs).
-- Nothing is removed and no row changes: two check constraints are replaced by wider ones, and the two functions are
-- edited in place in their live definitions, re-runnable (the way of review-high-thinking.sql), so every earlier change
-- to them stays. Apply after blueprint-save-flagged-drafts.sql and p1-4a-ai-cloudflare-fallback-and-budget.sql.
begin;
alter table public.spry_assessment_reviews drop constraint if exists spry_assessment_reviews_verdict_check;
alter table public.spry_assessment_reviews add constraint spry_assessment_reviews_verdict_check check(jsonb_typeof(verdict)='object' and octet_length(verdict::text)<=256000);
-- A failed job or a rejected publication review copies the findings into the founder's exception record, which held
-- 20,000 bytes: without this, the finish or the review itself would be refused.
alter table public.spry_assessment_exceptions drop constraint if exists spry_assessment_exceptions_details_check;
alter table public.spry_assessment_exceptions add constraint spry_assessment_exceptions_details_check check(octet_length(details::text)<=300000);
do $migration$
declare
 e record;def text;hits integer;
begin
 for e in select * from (values
  ('public.spry_record_assessment_review(uuid,text,text,boolean,jsonb)',$s$octet_length(p_verdict::text)>16000$s$,$s$octet_length(p_verdict::text)>256000$s$),
  ('public.spry_record_assessment_review(uuid,text,text,boolean,jsonb)',$s$jsonb_array_length(p_verdict->'findings')>12$s$,$s$jsonb_array_length(p_verdict->'findings')>40$s$),
  ('public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb)',$s$jsonb_array_length(p_findings)>12 or octet_length(p_findings::text)>16000$s$,$s$jsonb_array_length(p_findings)>40 or octet_length(p_findings::text)>256000$s$),
  ('public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb)',$s$length(p_review)>16000$s$,$s$length(p_review)>128000$s$),
  ('public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb)',$s$length(p_review) between 2 and 16000$s$,$s$length(p_review) between 2 and 128000$s$)
 ) as edits(fsig,old_text,new_text) loop
  def:=pg_get_functiondef(to_regprocedure(e.fsig));
  if def is null then raise exception 'review-findings-40: function % not found',e.fsig;end if;
  if position(e.new_text in def)>0 then continue;end if; -- already applied
  hits:=(length(def)-length(replace(def,e.old_text,'')))/length(e.old_text);
  if hits<>1 then raise exception 'review-findings-40: % has % copies of %',e.fsig,hits,e.old_text;end if;
  execute replace(def,e.old_text,e.new_text);
 end loop;
end $migration$;
insert into public.spry_schema_version(migration) values('review-findings-40') on conflict do nothing;
commit;
