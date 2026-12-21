-- WKYS: a founder quality check or AI rewrite is never refused by a count or a dollar amount (her words 21 Dec 2026: "the word
-- budget being the cause of a quality check refusal is petty and that type of thing needs to be stripped at the root"; 20 Dec
-- 2026: "i dont want cost to block a blueprint"). The metered reservation refused the publication_review after 6 for one
-- assessment revision (every edit of a published Blueprint shares that revision, two checks each) or 32 for a workspace, and
-- refused either founder purpose on the dollar budget. This removes exactly those, for publication_review and
-- editorial_regeneration only. Every call is still metered and receipted, and the spend alerts still tell her. Kept: owner,
-- consent, payment, suspension, pause and model-route checks, and the dollar fuse on unattended draft jobs and research.
-- Read from the live definitions and rewritten by pattern; re-run is a no-op; if anything is left, the whole file rolls back.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
do $$
declare p record;d text;n text;left_over integer;
 pat_count text:=$q$if p_purpose='publication_review' and\s*\(\(select count\(\*\) from public\.spry_ai_reservations where client_id=cid and purpose='publication_review'\)>=32\s*or \(select count\(\*\) from public\.spry_ai_reservations where client_id=cid and purpose='publication_review' and assessment_revision=rev\)>=6\)\s*then return null;end if;$q$;
begin
 for p in select oid,proname from pg_proc where pronamespace='public'::regnamespace and proname in ('spry_reserve_assessment_provider','spry_reserve_ai_cloudflare_fallback') loop
  d:=pg_get_functiondef(p.oid);
  n:=regexp_replace(d,pat_count,'','g');
  if p.proname='spry_reserve_assessment_provider' then
   n:=replace(n,' if cost>cfg.daily_microusd-used then if p_job',' if p_purpose not in (''publication_review'',''editorial_regeneration'') and cost>cfg.daily_microusd-used then if p_job');
   n:=replace(n,' if cost>cfg.assessment_microusd-life then return null;',' if p_purpose not in (''publication_review'',''editorial_regeneration'') and cost>cfg.assessment_microusd-life then return null;');
  else
   n:=replace(n,' if cost>cfg.daily_microusd-used or cost>cfg.assessment_microusd-life then return null;',' if original.purpose not in (''publication_review'',''editorial_regeneration'') and (cost>cfg.daily_microusd-used or cost>cfg.assessment_microusd-life) then return null;');
  end if;
  if n is distinct from d then execute n;end if;
 end loop;
 select count(*) into left_over from pg_proc where pronamespace='public'::regnamespace and proname in ('spry_reserve_assessment_provider','spry_reserve_ai_cloudflare_fallback')
  and (pg_get_functiondef(oid) ~ $q$purpose='publication_review'\)>=|purpose='publication_review' and assessment_revision=rev\)>=| if cost>cfg\.(daily|assessment)_microusd$q$
   or position('not in (''publication_review'',''editorial_regeneration'') and' in pg_get_functiondef(oid))=0);
 if left_over>0 then raise exception 'blueprint-founder-no-budget-refusal: % functions still refuse a founder check by count or cost',left_over;end if;
 if not exists(select 1 from pg_proc where pronamespace='public'::regnamespace and proname='spry_reserve_assessment_provider') then raise exception 'blueprint-founder-no-budget-refusal: spry_reserve_assessment_provider not found';end if;
end $$;
insert into public.spry_schema_version(migration) values('blueprint-founder-no-budget-refusal') on conflict do nothing;
commit;
