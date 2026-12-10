-- Blueprint check retry and second repair round (paid TEST batch on 0d713fa, 10 Dec 2026). Apply after
-- blueprint-finishing-part.sql.
-- p7: the second check failed on the network after 71 s and the draft was filed as unresolved; the check is now retried
-- once, so 'draft_review' may be reserved twice an attempt. p3 and p4: the second check raised findings in a section no
-- earlier check named; one more repair round now runs, so 'repair_review' may be reserved twice for the two rounds plus
-- one network retry each (four). Nothing else changes: two 'repair' calls, seven 'generation_part' calls, every other
-- purpose once, 14 calls an attempt and 42 a job, so the most an attempt can spend is unchanged.
-- Additive and re-runnable: one change inside one function, read from the live database (pg_get_functiondef), applied
-- only where its old text occurs exactly once; already applied is a no-op; anything else rolls the whole file back.
-- No table, row, constraint or grant changes.
begin;
do $migration$
declare
 fsig constant text:='public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)';
 old_text constant text:=$s$when 'generation_part' then 7 when 'repair' then 2 else 1 end)$s$;
 new_text constant text:=$s$when 'generation_part' then 7 when 'repair' then 2 when 'draft_review' then 2 when 'repair_review' then 4 else 1 end)$s$;
 def text;hits integer;
begin
 def:=pg_get_functiondef(to_regprocedure(fsig));
 if def is null then raise exception 'blueprint-review-rounds: function % not found',fsig;end if;
 if position(new_text in def)>0 then return;end if; -- already applied
 hits:=(length(def)-length(replace(def,old_text,'')))/length(old_text);
 if hits<>1 then raise exception 'blueprint-review-rounds: % has % copies of %; apply blueprint-finishing-part.sql first',fsig,hits,old_text;end if;
 execute replace(def,old_text,new_text);
end $migration$;
commit;
