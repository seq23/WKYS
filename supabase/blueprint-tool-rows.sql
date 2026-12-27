-- Every tool a plan needs gets a priced row (her ruling: several priced tools are fine). A research snapshot held at
-- most three vendor rows; it now holds fifteen, the same number as limits.vendors in server/assessment-research.mjs.
-- Apply BEFORE the code that sends more than three rows: without it spry_save_assessment_research returns null and the
-- research step of a paid Blueprint stops with "research job authority changed".
-- Additive and re-runnable: loosens one check constraint and one function test. No table, row or grant on existing data
-- changes, the byte limit (100,000) stays, and the whole file rolls back if either old text is not found exactly once.
begin;
do $migration$
declare
 def text;
 c record;
 old_text constant text:='jsonb_array_length(p_records)>3 ';
 new_text constant text:='jsonb_array_length(p_records)>15 ';
 hits integer;
begin
 def:=pg_get_functiondef(to_regprocedure('public.spry_save_assessment_research(uuid,uuid,jsonb)'));
 if def is null then raise exception 'blueprint-tool-rows: function not found';end if;
 hits:=(length(def)-length(replace(def,old_text,'')))/length(old_text);
 if hits=1 then
  execute replace(def,old_text,new_text);
 elsif hits<>0 or position(new_text in def)=0 then
  raise exception 'blueprint-tool-rows: the function has % copies of %',hits,old_text;
 end if;
 select k.conname,pg_get_constraintdef(k.oid) d into c from pg_constraint k
  where k.conrelid='public.spry_assessment_research_snapshots'::regclass and k.contype='c'
   and pg_get_constraintdef(k.oid) like '%jsonb_array_length(source_records)%';
 if c.conname is null then raise exception 'blueprint-tool-rows: row-count check not found';end if;
 if position('jsonb_array_length(source_records) <= 3)' in c.d)>0 then
  execute format('alter table public.spry_assessment_research_snapshots drop constraint %I',c.conname);
  execute format('alter table public.spry_assessment_research_snapshots add constraint %I %s',c.conname,
   replace(c.d,'jsonb_array_length(source_records) <= 3)','jsonb_array_length(source_records) <= 15)'));
 elsif position('jsonb_array_length(source_records) <= 15)' in c.d)=0 then
  raise exception 'blueprint-tool-rows: unexpected row-count check %',c.d;
 end if;
end $migration$;
insert into public.spry_schema_version(migration) values('blueprint-tool-rows') on conflict do nothing;
commit;
