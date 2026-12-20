-- Rollback-only PostgreSQL regression for blueprint-founder-rewrite-cap.sql. Reads function definitions only; no rows, no provider calls.
-- No function refuses a founder rewrite by count; the other limits and the eligibility check are still there.
begin;
do $$
declare d text;
begin
 select pg_get_functiondef(oid) into d from pg_proc where pronamespace='public'::regnamespace and proname='spry_reserve_assessment_provider';
 if d is null then raise exception 'spry_reserve_assessment_provider missing';end if;
 if exists(select 1 from pg_proc where pronamespace='public'::regnamespace and prokind='f' and pg_get_functiondef(oid) ~ $q$purpose='editorial_regeneration'\)>=12|purpose='editorial_regeneration' and assessment_revision=rev\)>=2$q$) then raise exception 'a rewrite count limit remains';end if;
 -- Kept: the private-unpublished-revision check for a rewrite, the publication review limits, and the dollar budget row.
 if position('r.state in (''needs_qa'',''ready_for_founder_review'',''held'',''rejected'')' in d)=0 then raise exception 'rewrite eligibility check was removed';end if;
 if d !~ $q$purpose='publication_review'\)>=32$q$ or d !~ $q$purpose='publication_review' and assessment_revision=rev\)>=6$q$ then raise exception 'publication review limits were removed';end if;
 if position('spry_ai_budget' in d)=0 then raise exception 'the dollar budget check was removed';end if;
end $$;
rollback;
