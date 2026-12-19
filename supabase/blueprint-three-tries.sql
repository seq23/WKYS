-- WKYS: three repair tries for an admission refusal too (her ruling 19 Dec 2026: "Everything else gets repaired. If it
-- can't be repaired, it becomes a flag in your founder review and the Blueprint still ships ... it needs 3 tries to be
-- repaird"; server/blueprint-limits.mjs ADMISSION_REPAIRS_MAX 2 -> 3).
-- The numbers are server/blueprint-limits.mjs CALL_CAPS, ATTEMPT_CALLS_MAX and JOB_CALLS_MAX:
--   'repair' 11 -> 12 an attempt (a pool of 6 writer rewrites, at most 2 for any one call; three admission rewrites; three
--   rounds of the editor answering the checker); calls an attempt 35 -> 36. The 30-call job limit (R10) is unchanged, so the
--   spend ceiling is unchanged.
-- On a database without it the old caps hold: the third admission rewrite is refused its reservation and the draft goes on
-- with that refusal as a founder flag; nothing is published unread.
-- Additive and re-runnable, the same way as blueprint-writer-strikes.sql: text swaps inside two functions read from the live
-- database, each applied only where its old text occurs exactly once; already applied is a no-op; anything else rolls back.
-- One schema_version row. No table, row, constraint or grant on existing data changes.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
alter table public.spry_schema_version enable row level security;
revoke all on public.spry_schema_version from public,anon,authenticated;
create temp table three_tries_swaps(sig text not null,old_text text not null,new_text text not null) on commit drop;
insert into three_tries_swaps values
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',
  $s$when 'generation_part' then 16 when 'repair' then 11 when 'draft_review' then 2 when 'repair_review' then 4 else 1 end)$s$,
  $s$when 'generation_part' then 16 when 'repair' then 12 when 'draft_review' then 2 when 'repair_review' then 4 else 1 end)$s$),
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',
  $s$j.attempt_ai_calls>=35 or j.ai_calls>=30$s$,$s$j.attempt_ai_calls>=36 or j.ai_calls>=30$s$),
 ('public.spry_reserve_ai_cloudflare_fallback(uuid,text,bigint,bigint,uuid)',
  $s$j.attempt_ai_calls>=35 or j.ai_calls>=30$s$,$s$j.attempt_ai_calls>=36 or j.ai_calls>=30$s$);
do $migration$
declare
 fsig text;def text;s record;hits integer;missing integer:=0;
begin
 for fsig in select distinct v.sig from three_tries_swaps v loop
  def:=pg_get_functiondef(to_regprocedure(fsig));
  if def is null then raise exception 'blueprint-three-tries: function % not found',fsig;end if;
  for s in select v.old_text,v.new_text from three_tries_swaps v where v.sig=fsig loop
   hits:=(length(def)-length(replace(def,s.old_text,'')))/length(s.old_text);
   if hits=0 and position(s.new_text in def)>0 then continue;end if; -- already applied
   -- A database without blueprint-writer-strikes.sql (a clean CI database: that file was applied by hand to the live one)
   -- has neither text: nothing is changed there and no schema_version row is written, so it is never reported applied.
   if hits=0 then missing:=missing+1;raise notice 'blueprint-three-tries: % lacks the writer-strikes caps; skipped',fsig;continue;end if;
   if hits<>1 then raise exception 'blueprint-three-tries: % has % copies of %; apply blueprint-writer-strikes.sql first',fsig,hits,s.old_text;end if;
   def:=replace(def,s.old_text,s.new_text);
  end loop;
  execute def;
 end loop;
 if missing=0 then insert into public.spry_schema_version(migration) values('blueprint-three-tries') on conflict do nothing;end if;
end $migration$;
commit;
