-- P1.4A read-only disposable-Postgres schema smoke. Does not use customer records.
-- Run after all governed migrations, with an isolated database and an authorized
-- PostgreSQL administrator. This proves catalog contracts only, not a live journey.
set statement_timeout='20s';
set lock_timeout='3s';
do $p14a$
declare name text; default_policy record;
begin
 if to_regclass('public.spry_blueprint_revisions') is null
 or to_regclass('public.spry_blueprint_publication_history') is null
 or to_regclass('public.spry_blueprint_editorial_events') is null
 or to_regclass('public.spry_blueprint_owners') is null
 or to_regclass('public.spry_blueprint_policy_versions') is null
 or to_regclass('public.spry_blueprint_cost_items') is null
 or to_regclass('public.spry_blueprint_cost_audit') is null
 or to_regclass('public.spry_blueprint_approvals') is null
 or to_regclass('public.spry_blueprint_delivery_retry_audit') is null
 then raise exception 'P1.4A schema objects missing';end if;
 foreach name in array array['spry_blueprint_owners','spry_blueprint_policy_versions','spry_blueprint_holds',
 'spry_blueprint_revisions','spry_blueprint_current','spry_blueprint_approvals',
 'spry_blueprint_publication_history','spry_blueprint_editorial_events',
 'spry_blueprint_cost_items','spry_blueprint_cost_audit','spry_blueprint_rate_assumptions',
 'spry_blueprint_rate_audit','spry_blueprint_scope_attestations','spry_blueprint_scope_audit',
 'spry_blueprint_delivery_retry_audit'] loop
  if not exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relname=name and c.relrowsecurity)
  then raise exception 'P1.4A table % does not have RLS', name;end if;
  if has_table_privilege('anon',format('public.%I',name),'SELECT')
  or has_table_privilege('authenticated',format('public.%I',name),'SELECT')
  then raise exception 'P1.4A private table % is publicly readable',name;end if;
 end loop;
 if has_function_privilege('anon','public.spry_blueprint_get(uuid)','EXECUTE')
 or has_function_privilege('anon','public.spry_blueprint_release(uuid,integer)','EXECUTE')
 or has_function_privilege('anon','public.spry_blueprint_policy()','EXECUTE')
 then raise exception 'P1.4A owner RPC exposed to anonymous role';end if;
 if not has_function_privilege('authenticated','public.spry_blueprint_release(uuid,integer)','EXECUTE')
 then raise exception 'Owner-guarded release RPC unavailable';end if;
 select * into default_policy from public.spry_blueprint_policy_versions order by version limit 1;
 if not found or default_policy.margin_bps<>6500 or default_policy.editorial_mode<>'MANUAL_ALL'
 then raise exception 'Initial 65 percent MANUAL_ALL policy missing or corrupt';end if;
 if not exists(select 1 from pg_catalog.pg_trigger t join pg_catalog.pg_class c on c.oid=t.tgrelid
 join pg_catalog.pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relname='spry_assessment_publications'
 and not t.tgisinternal and t.tgfoid='public.spry_guard_publication_binding()'::regprocedure)
 then raise exception 'Original publication trigger is not attached';end if;
 if not exists(select 1 from pg_catalog.pg_trigger t join pg_catalog.pg_class c on c.oid=t.tgrelid
 where c.relname='spry_blueprint_revisions' and t.tgname='spry_blueprint_content_immutable')
 then raise exception 'Immutable revision guard missing';end if;
 if not exists(select 1 from pg_catalog.pg_trigger t join pg_catalog.pg_class c on c.oid=t.tgrelid
 where c.relname='spry_blueprint_publication_history' and t.tgname='spry_blueprint_history_immutable')
 then raise exception 'Immutable history guard missing';end if;
 if not exists(select 1 from pg_catalog.pg_trigger t join pg_catalog.pg_class c on c.oid=t.tgrelid
 where c.relname='spry_blueprint_editorial_events' and t.tgname='spry_blueprint_events_immutable')
 then raise exception 'Append-only editorial decision guard missing';end if;
 -- Immutable evidence audit and counted editorial generations are release-critical.
 foreach name in array array['spry_blueprint_cost_audit_immutable','spry_blueprint_rate_audit_immutable',
 'spry_blueprint_scope_audit_immutable','spry_blueprint_retry_audit_immutable'] loop
  if not exists(select 1 from pg_catalog.pg_trigger t where t.tgname=name and not t.tgisinternal)
  then raise exception 'Missing immutable evidence audit trigger %',name;end if;
 end loop;
 if position('editorial_regeneration' in pg_catalog.pg_get_functiondef('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)'::regprocedure))=0
 then raise exception 'Bounded editorial regeneration reservation missing';end if;
 if position('review_id=null' in pg_catalog.pg_get_functiondef('public.spry_blueprint_cost_save(uuid,integer,jsonb,text)'::regprocedure))=0
 or position('review_id=null' in pg_catalog.pg_get_functiondef('public.spry_blueprint_attest_scope(uuid,integer,jsonb,text,text)'::regprocedure))=0
 then raise exception 'Economics changes do not invalidate independent QA';end if;
 if position('spry_blueprint_approvals' in pg_catalog.pg_get_functiondef('public.spry_guard_publication_binding()'::regprocedure))=0
 then raise exception 'Direct publication is not guarded by exact approvals';end if;
 if position('aal2' in pg_catalog.pg_get_functiondef('public.spry_blueprint_owner_allowed()'::regprocedure))=0
 then raise exception 'Owner MFA AAL2 check missing';end if;
 if not exists (select 1 from pg_catalog.pg_views v where schemaname='public' and viewname='spry_lifecycle_eligible'
 and definition like '%blueprint_ready%revision-%')
 then raise exception 'Correction publication delivery event is not in lifecycle view';end if;
end $p14a$;
select 'P1.4A disposable DB schema/RLS/trigger smoke PASS; transactional journey NOT tested' as result;

-- Additive AI provider routing and Workers AI fallback extension. Read-only
-- catalog checks; run BEFORE intentionally unpausing new owner AI operations.
do $p14a_ai$
declare name text; all_paused boolean;
begin
 foreach name in array array['spry_ai_provider_keys','spry_ai_model_roles',
   'spry_ai_routing_audit','spry_ai_fallback_roles','spry_ai_operations'] loop
  if not exists (select 1 from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname=name and c.relrowsecurity)
  then raise exception 'AI provider private table % missing RLS', name;end if;
  if has_table_privilege('anon',format('public.%I',name),'SELECT')
   or has_table_privilege('authenticated',format('public.%I',name),'SELECT')
  then raise exception 'AI provider private table % exposed',name;end if;
 end loop;
 if has_function_privilege('anon','public.spry_ai_operations_overview()','EXECUTE')
  or has_function_privilege('anon',
   'public.spry_ai_cloudflare_credential_set(text,text,text,text,bigint,text)','EXECUTE')
  or has_function_privilege('anon',
   'public.spry_ai_operations_budget_set(bigint,bigint,bigint,boolean,bigint,text)','EXECUTE')
 then raise exception 'AI provider owner controls exposed to anon';end if;
 if has_function_privilege('authenticated',
   'public.spry_reserve_ai_cloudflare_fallback(uuid,text,bigint,bigint,uuid)','EXECUTE')
 then raise exception 'AI provider fallback reservation exposed to authenticated clients';end if;
 if not exists(select 1 from pg_catalog.pg_trigger t
   where t.tgname='spry_ai_budget_owner_writes_only' and not t.tgisinternal)
 then raise exception 'Legacy direct budget write guard missing';end if;
 if not exists(select 1 from pg_catalog.pg_trigger t
   where t.tgname='spry_ai_routing_audit_no_update' and not t.tgisinternal)
 then raise exception 'AI provider audit immutability missing';end if;
 if not exists(select 1 from information_schema.columns
   where table_schema='public' and table_name='spry_ai_reservations'
   and column_name='fallback_of') then raise exception 'Durable fallback linkage missing';end if;
 if position('spry_ai_operations' in pg_catalog.pg_get_functiondef(
   'public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)'::regprocedure))=0
 then raise exception 'Primary reservations bypass the owner emergency pause';end if;
 if position('spry_ai_reservations' in pg_catalog.pg_get_functiondef(
   'public.spry_reserve_ai_cloudflare_fallback(uuid,text,bigint,bigint,uuid)'::regprocedure))=0
 then raise exception 'Cloudflare fallback reservation ledger not bound';end if;
 select paused into all_paused from public.spry_ai_operations where id=true;
 if all_paused is distinct from true then raise exception 'New AI settings were not initially paused';end if;
end $p14a_ai$;
select 'P1.4A AI provider SQL catalog smoke PASS (not E2E/provider proof)' as result;
