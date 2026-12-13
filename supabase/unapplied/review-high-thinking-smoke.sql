begin;
-- Rollback-only PostgreSQL regression for review-high-thinking.sql. Runs only on the disposable CI database after the
-- migration (never in production). Proves the reservation function now admits a Gemini independent_review call of
-- 48,000 output tokens, still refuses more than 64,000 for anyone, and keeps Claude's writer branch.
do $$ declare d text; begin
 select pg_get_functiondef('public.spry_reserve_assessment_provider'::regproc) into d;
 if d not like '%p_provider=''gemini'' and role_name=''independent_review'' and p_output<=48000%' then raise exception 'the checker cannot reserve 48,000 output tokens'; end if;
 if d like '%p_output<=16000%' then raise exception 'the old 16,000 checker cap is still in the function'; end if;
 if d not like '%p_output not between 1 and 64000%' then raise exception 'the 64,000 ceiling for every call is gone'; end if;
 if d not like '%p_provider=''anthropic'' and role_name=''blueprint_generation''%' then raise exception 'the Claude writer branch changed'; end if;
end $$;
rollback;
