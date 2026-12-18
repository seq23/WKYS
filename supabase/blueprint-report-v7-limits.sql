-- v7 report size (frozen design PD21, R3: nothing in a Blueprint is cut for length). The largest case the v7 engine can
-- write (15 full cards, 14 further plans, 80 ranked lines, 11 growth moves, the sponsor edition) measures 436,028
-- characters (scripts/report-size-v7-test.mjs); v8 (16 Dec 2026) gives every workflow its Finished work record, so the
-- largest case measures 486,506 and the report cap moves from 340,000 (or from 560,000, this file's first version, if
-- that was applied) to 610,000 characters, the same number as server/blueprint-limits.mjs REPORT_MAX. Apply this BEFORE deploying the code that raises REPORT_MAX.
-- The structured export cap stays as live (supabase/blueprint-richer-limits.sql); it already holds the largest snapshot.
-- Additive and re-runnable: every public function whose live definition carries the old report range, and every check
-- constraint on spry_blueprint_revisions that carries it, is rewritten with the new number; nothing else changes. The
-- whole file rolls back if a function named below is missing or no guard is found.
begin;
do $migration$
declare
 f record;def text;c record;n integer:=0;
begin
 for f in select p.oid from pg_proc p join pg_namespace s on s.oid=p.pronamespace
  where s.nspname='public' and p.prokind='f' and (position('between 100 and '||'340000' in pg_get_functiondef(p.oid))>0 or position('between 100 and '||'560000' in pg_get_functiondef(p.oid))>0) loop
  def:=replace(replace(pg_get_functiondef(f.oid),'between 100 and '||'340000','between 100 and '||'610000'),'between 100 and '||'560000','between 100 and '||'610000');
  execute def;n:=n+1;
 end loop;
 -- The functions that write a report must all carry the new cap afterwards (finish, publish, save revision, flagged save).
 for f in select unnest(array['public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb)','public.spry_publish_assessment_v2(uuid,integer,text,text,boolean,uuid,uuid,uuid,jsonb)','public.spry_blueprint_save_revision(uuid,integer,text,jsonb,text,text)']) sig loop
  if to_regprocedure(f.sig) is null then raise exception 'blueprint-report-v7-limits: function % not found',f.sig;end if;
  if position('340000' in pg_get_functiondef(to_regprocedure(f.sig)))>0 or position('560000' in pg_get_functiondef(to_regprocedure(f.sig)))>0 then raise exception 'blueprint-report-v7-limits: % still carries the old cap',f.sig;end if;
 end loop;
 for c in select t.relname,k.conname,pg_get_constraintdef(k.oid) d from pg_constraint k join pg_class t on t.oid=k.conrelid join pg_namespace s on s.oid=t.relnamespace
  where s.nspname='public' and k.contype='c' and t.relname='spry_blueprint_revisions' and (pg_get_constraintdef(k.oid) like '%length(report)%340000%' or pg_get_constraintdef(k.oid) like '%length(report)%560000%') loop
  execute format('alter table public.%I drop constraint %I',c.relname,c.conname);
  execute format('alter table public.%I add constraint %I %s',c.relname,c.conname,replace(replace(c.d,'340000','610000'),'560000','610000'));
  n:=n+1;
 end loop;
 raise notice 'blueprint-report-v7-limits: % guards moved to 610000',n;
end $migration$;
commit;
