-- The independent checker thinks at high with a 48,000-token output cap (server/ai-providers.mjs REVIEW_THINKING_LEVEL,
-- REVIEW_MAX_OUTPUT; coordinator, 13 Dec 2026). Paid TEST p3 on b4cdbc9 used 15,356 thinking tokens at high and ran out of
-- the 16,000 cap; 48,000 is about 3x that and inside Gemini 3.1 Pro's 64K output limit.
-- One token changes in the live definition of spry_reserve_assessment_provider, in place and re-runnable, the way every
-- change since blueprint-generous-urgent.sql is made (blueprint-writer-room.sql): the function is never re-created from a
-- copy, so the later changes (part-call limits, writer pauses, the 96,000 writer cap) stay exactly as they are.
-- Applied live by the coordinator on 13 Dec 2026 as this same one-token edit.
begin;
do $migration$
declare
 fsig constant text:='public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)';
 old_text constant text:=$s$role_name='independent_review' and p_output<=16000)$s$;
 new_text constant text:=$s$role_name='independent_review' and p_output<=48000)$s$;
 def text;hits integer;
begin
 def:=pg_get_functiondef(to_regprocedure(fsig));
 if def is null then raise exception 'review-high-thinking: function % not found',fsig;end if;
 if position(new_text in def)>0 then return;end if; -- already applied
 hits:=(length(def)-length(replace(def,old_text,'')))/length(old_text);
 if hits<>1 then raise exception 'review-high-thinking: % has % copies of %; apply blueprint-generous-urgent.sql first',fsig,hits,old_text;end if;
 execute replace(def,old_text,new_text);
end $migration$;
commit;
