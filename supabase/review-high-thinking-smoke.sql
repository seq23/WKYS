-- Rollback-only PostgreSQL regression for review-high-thinking.sql (disposable CI database only, never production).
-- Proves the checker's cap is the one token that changed: a Gemini independent_review call may reserve 48,000 output
-- tokens, the old 16,000 is gone, and the later changes to the function are intact (the 96,000 writer cap, the
-- generation_part branch, the writer pauses in the attempt bound).
begin;
do $$ declare d text; begin
 d:=pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)'));
 if (length(d)-length(replace(d,$s$role_name='independent_review' and p_output<=48000)$s$,'')))/length($s$role_name='independent_review' and p_output<=48000)$s$)<>1 then raise exception 'the checker cap 48000 is not present exactly once'; end if;
 if position('p_output<=16000' in d)>0 then raise exception 'the old 16,000 checker cap is still in the function'; end if;
 if position('p_output not between 1 and 96000' in d)=0 then raise exception 'the 96,000 writer cap is gone'; end if;
 if position('generation_part' in d)=0 then raise exception 'the generation_part branch is gone'; end if;
 if position('writer_pauses' in d)=0 then raise exception 'the writer pauses in the attempt bound are gone'; end if;
end $$;
rollback;
