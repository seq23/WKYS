-- WKYS: founder-asked AI rewrites have no call-count cap (founder walk 15 and 9, her words 20 Dec 2026: "i dont want cost to
-- block a blueprint"; "Founder-asked rewrites get no call-count cap; the dollar ceiling stays as the runaway guard"). The metered
-- reservation functions refused an editorial_regeneration at 12 for a workspace or 2 for one draft version, failed tries included.
-- This removes exactly that count check from every function that carries it and nothing else: the eligibility check (a private,
-- unpublished revision only), the publication_review limits, the consent / suspension checks and the database dollar budget
-- (spry_ai_budget) all stay, so the dollar ceiling is still the only runaway guard. Each function is read from the live database
-- (pg_get_functiondef) and rewritten by pattern; already applied is a no-op; if the check remains anywhere afterwards, or none was
-- found on a first run, the whole file rolls back. No row changes. Additive and re-runnable.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
do $$
declare p record;d text;n text;changed integer:=0;left_over integer;
 pat text:=$q$if p_purpose='editorial_regeneration' and\s*\(\(select count\(\*\) from public\.spry_ai_reservations where client_id=cid and purpose='editorial_regeneration'\)>=12\s*or \(select count\(\*\) from public\.spry_ai_reservations where client_id=cid and purpose='editorial_regeneration' and assessment_revision=rev\)>=2\)\s*then return null;end if;$q$;
 loose text:=$q$purpose='editorial_regeneration'\)>=12|purpose='editorial_regeneration' and assessment_revision=rev\)>=2$q$;
begin
 for p in select oid,proname from pg_proc where pronamespace='public'::regnamespace and prokind='f' loop
  d:=pg_get_functiondef(p.oid);
  n:=regexp_replace(d,pat,'','g');
  if n is distinct from d then execute n;changed:=changed+1;end if;
 end loop;
 select count(*) into left_over from pg_proc where pronamespace='public'::regnamespace and prokind='f' and pg_get_functiondef(oid) ~ loose;
 if left_over>0 then raise exception 'blueprint-founder-rewrite-cap: % functions still carry a rewrite count limit',left_over;end if;
 if changed=0 and not exists(select 1 from public.spry_schema_version where migration='blueprint-founder-rewrite-cap') and not exists(select 1 from pg_proc where pronamespace='public'::regnamespace and proname='spry_reserve_assessment_provider') then raise exception 'blueprint-founder-rewrite-cap: spry_reserve_assessment_provider not found';end if;
end $$;
insert into public.spry_schema_version(migration) values('blueprint-founder-rewrite-cap') on conflict do nothing;
commit;
