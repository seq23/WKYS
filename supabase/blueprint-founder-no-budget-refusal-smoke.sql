-- Rollback-only PostgreSQL regression for blueprint-founder-no-budget-refusal.sql. Reads definitions only; no rows, no provider calls.
begin;
do $$
declare d text;f text;
begin
 select pg_get_functiondef(oid) into d from pg_proc where pronamespace='public'::regnamespace and proname='spry_reserve_assessment_provider';
 select pg_get_functiondef(oid) into f from pg_proc where pronamespace='public'::regnamespace and proname='spry_reserve_ai_cloudflare_fallback';
 if d is null or f is null then raise exception 'reservation functions missing';end if;
 if d ~ $q$purpose='publication_review'\)>=|purpose='publication_review' and assessment_revision=rev\)>=$q$ then raise exception 'a quality check count limit remains';end if;
 if d||f ~ $q$ if cost>cfg\.(daily|assessment)_microusd$q$ then raise exception 'a founder check can still be refused by cost';end if;
 -- Kept: the unattended job's dollar fuse, the owner check, consent, and the metered insert.
 if d !~ 'cost>cfg\.daily_microusd-used' or d !~ 'cost>cfg\.assessment_microusd-life' then raise exception 'the draft job fuse was removed';end if;
 if position('spry_blueprint_owners where user_id=p_actor' in d)=0 or position('a.ai_consent_at is null' in d)=0 or position('insert into public.spry_ai_reservations' in d)=0 then raise exception 'an access, consent or metering step was removed';end if;
end $$;
rollback;
