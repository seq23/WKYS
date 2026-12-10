-- More output room for the Claude Blueprint writer (paid TEST batch on 0d713fa, 10 Dec 2026). Apply after
-- blueprint-review-rounds.sql.
-- p10 (a three-plant division Blueprint): the shared writer call used 61,624 of its 64,000 output tokens (about 46K of it
-- thinking), and the batch's top Claude calls reached 63,198, 61,775 and 61,624: within 4% of the cap, where a call stops
-- at max_tokens and the paid draft is lost. Claude writing a Blueprint may now reserve up to 96,000 output tokens (1.5x
-- the most ever used; Opus 5.5 streams up to 128K). The independent check keeps 16,000 and every other call 6,000.
-- Money is still reserved for every token before the call (at $20 per million, $1.92 of output for a full writer call,
-- was $1.28), and every other limit is unchanged: 14 calls an attempt, 42 a job, the per-purpose caps, 3 attempts, and
-- the per-Blueprint and daily budgets, under which each call must still fit its own worst case.
-- Additive and re-runnable: one change inside one function, read from the live database (pg_get_functiondef), applied
-- only where its old text occurs exactly once; already applied is a no-op; anything else rolls the whole file back.
-- No table, row, constraint or grant changes.
begin;
do $migration$
declare
 fsig constant text:='public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)';
 old_text constant text:=$s$p_output not between 1 and 64000 or (p_output>6000 and$s$;
 new_text constant text:=$s$p_output not between 1 and 96000 or (p_output>6000 and$s$;
 def text;hits integer;
begin
 def:=pg_get_functiondef(to_regprocedure(fsig));
 if def is null then raise exception 'blueprint-writer-room: function % not found',fsig;end if;
 if position(new_text in def)>0 then return;end if; -- already applied
 hits:=(length(def)-length(replace(def,old_text,'')))/length(old_text);
 if hits<>1 then raise exception 'blueprint-writer-room: % has % copies of %; apply blueprint-generous-urgent.sql first',fsig,hits,old_text;end if;
 execute replace(def,old_text,new_text);
end $migration$;
commit;
