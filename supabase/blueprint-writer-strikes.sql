-- WKYS: three strikes for each writer call (her ruling 15 Dec 2026: "why cant each call get 2 retries---like 3 strikes or
-- you are out?"; server/blueprint-writer.mjs, server/blueprint-limits.mjs).
-- The numbers are server/blueprint-limits.mjs CALL_CAPS, ATTEMPT_CALLS_MAX and JOB_CALLS_MAX:
--   'repair' 5 -> 11 an attempt (a pool of 6 writer rewrites, at most 2 for any one call; two admission rewrites; three
--   rounds of the editor answering the checker); calls an attempt 29 -> 35. The 30-call job limit (R10) is unchanged, so the
--   spend ceiling is unchanged.
-- On a database without it the old caps hold: a reservation past the old cap is refused and the draft is held for the
-- founder; nothing is published.
-- Additive and re-runnable, the same way as blueprint-editor-rounds.sql: text swaps inside two functions read from the live
-- database, each applied only where its old text occurs exactly once; already applied is a no-op; anything else rolls back.
-- One schema_version row. No table, row, constraint or grant on existing data changes.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
alter table public.spry_schema_version enable row level security;
revoke all on public.spry_schema_version from public,anon,authenticated;
create temp table writer_strikes_swaps(sig text not null,old_text text not null,new_text text not null) on commit drop;
insert into writer_strikes_swaps values
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',
  $s$when 'generation_part' then 16 when 'repair' then 5 when 'draft_review' then 2 when 'repair_review' then 4 else 1 end)$s$,
  $s$when 'generation_part' then 16 when 'repair' then 11 when 'draft_review' then 2 when 'repair_review' then 4 else 1 end)$s$),
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',
  $s$j.attempt_ai_calls>=29 or j.ai_calls>=30$s$,$s$j.attempt_ai_calls>=35 or j.ai_calls>=30$s$),
 ('public.spry_reserve_ai_cloudflare_fallback(uuid,text,bigint,bigint,uuid)',
  $s$j.attempt_ai_calls>=29 or j.ai_calls>=30$s$,$s$j.attempt_ai_calls>=35 or j.ai_calls>=30$s$);
do $migration$
declare
 fsig text;def text;s record;hits integer;
begin
 for fsig in select distinct v.sig from writer_strikes_swaps v loop
  def:=pg_get_functiondef(to_regprocedure(fsig));
  if def is null then raise exception 'blueprint-writer-strikes: function % not found',fsig;end if;
  for s in select v.old_text,v.new_text from writer_strikes_swaps v where v.sig=fsig loop
   hits:=(length(def)-length(replace(def,s.old_text,'')))/length(s.old_text);
   if hits=0 and position(s.new_text in def)>0 then continue;end if; -- already applied
   if hits<>1 then raise exception 'blueprint-writer-strikes: % has % copies of %; apply blueprint-editor-rounds.sql first',fsig,hits,s.old_text;end if;
   def:=replace(def,s.old_text,s.new_text);
  end loop;
  execute def;
 end loop;
end $migration$;
insert into public.spry_schema_version(migration) values('blueprint-writer-strikes') on conflict do nothing;
commit;
