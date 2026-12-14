-- WKYS engine P4 (frozen v7 design PD21, PD22, R10; plan ambiguity 1, coordinator ruling 12 Dec 2026): the v7 call plan.
-- APPLIED to the live database 13 Dec 2026 (spry_schema_version blueprint-writer-v7; generation_part limit 12 read back 14 Dec).
-- It is not listed in scripts/activation/acceptance-inventory.mjs: no switch-on script re-applies it.
-- On a database without it the old caps hold: a 15-workflow v7 Blueprint needs 8 part calls plus growth, sponsor and finishing,
-- and the database refuses the reservation past the seventh 'generation_part' call (the writer then pauses or holds the
-- draft for the founder; nothing is published).
-- The numbers are server/blueprint-limits.mjs CALL_CAPS, ATTEMPT_CALLS_MAX and JOB_CALLS_MAX:
--   'generation_part' 7 -> 12 an attempt (8 parts of 2 workflows, growth, sponsor, finishing, one inline retry);
--   calls an attempt 14 -> 22 (the sum of every purpose's cap); calls a job 42 -> 30 (R10: the 30-call job limit counts
--   every call of every attempt). The retry gates (ai_calls < 30) are unchanged.
-- Additive and re-runnable: three text swaps inside two functions, read from the live database (pg_get_functiondef),
-- each applied only where its old text occurs exactly once; already applied is a no-op; anything else rolls the whole
-- file back. One schema_version row. No table, row, constraint or grant on existing data changes.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
alter table public.spry_schema_version enable row level security;
revoke all on public.spry_schema_version from public,anon,authenticated;
create temp table writer_v7_swaps(sig text not null,old_text text not null,new_text text not null) on commit drop;
insert into writer_v7_swaps values
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',
  $s$when 'generation_part' then 7 when 'repair' then 2 when 'draft_review' then 2 when 'repair_review' then 4 else 1 end)$s$,
  $s$when 'generation_part' then 12 when 'repair' then 2 when 'draft_review' then 2 when 'repair_review' then 4 else 1 end)$s$),
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',
  $s$j.attempt_ai_calls>=14 or j.ai_calls>=42$s$,$s$j.attempt_ai_calls>=22 or j.ai_calls>=30$s$),
 ('public.spry_reserve_ai_cloudflare_fallback(uuid,text,bigint,bigint,uuid)',
  $s$j.attempt_ai_calls>=14 or j.ai_calls>=42$s$,$s$j.attempt_ai_calls>=22 or j.ai_calls>=30$s$);
do $migration$
declare
 fsig text;def text;s record;hits integer;
begin
 for fsig in select distinct v.sig from writer_v7_swaps v loop
  def:=pg_get_functiondef(to_regprocedure(fsig));
  if def is null then raise exception 'blueprint-writer-v7: function % not found',fsig;end if;
  for s in select v.old_text,v.new_text from writer_v7_swaps v where v.sig=fsig loop
   hits:=(length(def)-length(replace(def,s.old_text,'')))/length(s.old_text);
   if hits=0 and position(s.new_text in def)>0 then continue;end if; -- already applied
   if hits<>1 then raise exception 'blueprint-writer-v7: % has % copies of %; apply blueprint-review-rounds.sql first',fsig,hits,s.old_text;end if;
   def:=replace(def,s.old_text,s.new_text);
  end loop;
  execute def;
 end loop;
end $migration$;
insert into public.spry_schema_version(migration) values('blueprint-writer-v7') on conflict do nothing;
commit;
