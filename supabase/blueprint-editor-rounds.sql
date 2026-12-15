-- WKYS: room for the managing editor (14 Dec 2026, server/blueprint-editor.mjs).
-- APPLIED to the live database 15 Dec 2026 (generation_part 16, repair 5, attempt calls 29 read back after apply).
-- The numbers are server/blueprint-limits.mjs CALL_CAPS, ATTEMPT_CALLS_MAX and JOB_CALLS_MAX:
--   'generation_part' 12 -> 16 an attempt (three desk readers and the editor's one pass over the whole draft);
--   'repair' 2 -> 5 an attempt (the writer's own rewrite and one admission rewrite, then three rounds of the editor answering the
--   checker); calls an attempt 22 -> 29 (the sum of every purpose's cap). The 30-call job limit (R10) is unchanged.
-- On a database without it the old caps hold: the reservation past the old cap is refused and the draft is held for the
-- founder; nothing is published.
-- Additive and re-runnable, the same way as blueprint-writer-v7.sql: text swaps inside two functions read from the live database,
-- each applied only where its old text occurs exactly once; already applied is a no-op; anything else rolls back.
-- One schema_version row. No table, row, constraint or grant on existing data changes.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
alter table public.spry_schema_version enable row level security;
revoke all on public.spry_schema_version from public,anon,authenticated;
create temp table editor_rounds_swaps(sig text not null,old_text text not null,new_text text not null) on commit drop;
insert into editor_rounds_swaps values
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',
  $s$when 'generation_part' then 12 when 'repair' then 2 when 'draft_review' then 2 when 'repair_review' then 4 else 1 end)$s$,
  $s$when 'generation_part' then 16 when 'repair' then 5 when 'draft_review' then 2 when 'repair_review' then 4 else 1 end)$s$),
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',
  $s$j.attempt_ai_calls>=22 or j.ai_calls>=30$s$,$s$j.attempt_ai_calls>=29 or j.ai_calls>=30$s$),
 ('public.spry_reserve_ai_cloudflare_fallback(uuid,text,bigint,bigint,uuid)',
  $s$j.attempt_ai_calls>=22 or j.ai_calls>=30$s$,$s$j.attempt_ai_calls>=29 or j.ai_calls>=30$s$);
do $migration$
declare
 fsig text;def text;s record;hits integer;
begin
 for fsig in select distinct v.sig from editor_rounds_swaps v loop
  def:=pg_get_functiondef(to_regprocedure(fsig));
  if def is null then raise exception 'blueprint-editor-rounds: function % not found',fsig;end if;
  for s in select v.old_text,v.new_text from editor_rounds_swaps v where v.sig=fsig loop
   hits:=(length(def)-length(replace(def,s.old_text,'')))/length(s.old_text);
   if hits=0 and position(s.new_text in def)>0 then continue;end if; -- already applied
   if hits<>1 then raise exception 'blueprint-editor-rounds: % has % copies of %; apply blueprint-writer-v7.sql first',fsig,hits,s.old_text;end if;
   def:=replace(def,s.old_text,s.new_text);
  end loop;
  execute def;
 end loop;
end $migration$;
insert into public.spry_schema_version(migration) values('blueprint-editor-rounds') on conflict do nothing;
commit;
