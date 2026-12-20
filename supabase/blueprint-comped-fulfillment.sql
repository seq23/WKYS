-- WKYS: a TEST100 (comped) Blueprint order is fulfilled like a paid one (her rulings 10 Dec 2026: "we should do a TEST100
-- coupon for 100% off and test this ourselves"; "test100 should work for whomever i give it to"). Found 19 Dec 2026 on her
-- own live TEST100 order: the intake save refused it, because every Blueprint fulfillment function asked for
-- status='paid' and a TEST100 order is status='comped' (p1-7-blueprint-test100.sql).
-- Scope: only the Blueprint fulfillment path (intake save, draft queue, job, AI reservations, finish, publish, release,
-- founder queue, stall and invitation scans, review receipt, diagnostic reuse). Revenue, metrics, credit, upgrade and
-- implementation functions keep status='paid': a free grant is never paid revenue and never earns a Transformation credit.
-- Additive and re-runnable: each function is read from the live database (pg_get_functiondef) and only its
-- "kind='assessment' and status='paid'" checks become "kind='assessment' and status in ('paid','comped')". Already applied
-- is a no-op; a listed function with no such check rolls the whole file back. One schema_version row. No table, row,
-- constraint or grant changes.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
alter table public.spry_schema_version enable row level security;
revoke all on public.spry_schema_version from public,anon,authenticated;
do $$
declare f text; d text; n text;
 fs text[]:=array['spry_save_p0_intake','spry_queue_assessment_draft','spry_begin_assessment_job','spry_reserve_assessment_ai',
  'spry_reserve_assessment_provider','spry_reserve_ai_cloudflare_fallback','spry_finish_assessment_job','spry_publish_assessment_v2',
  'spry_blueprint_release','spry_blueprint_release_due','spry_blueprint_get','spry_blueprint_queue','spry_blueprint_urgent_details',
  'spry_enqueue_blueprint_stalls','spry_scan_jobs','spry_validate_review_receipt','spry_next_paid_invitation','spry_reuse_diagnostic'];
 p regprocedure;
begin
 foreach f in array fs loop
  select oid::regprocedure into p from pg_proc where pronamespace='public'::regnamespace and proname=f;
  if p is null then raise exception 'blueprint-comped-fulfillment: % missing',f; end if;
  d:=pg_get_functiondef(p);
  n:=regexp_replace(d,'([a-z0-9_]+\.)kind=''assessment'' and \1status=''paid''','\1kind=''assessment'' and \1status in (''paid'',''comped'')','g');
  n:=regexp_replace(n,'([^.a-z0-9_])kind=''assessment'' and status=''paid''','\1kind=''assessment'' and status in (''paid'',''comped'')','g');
  if n<>d then execute n;
  elsif position('status in (''paid'',''comped'')' in d)=0 then raise exception 'blueprint-comped-fulfillment: % has no paid check',f;
  end if;
 end loop;
end $$;
insert into public.spry_schema_version(migration) values('blueprint-comped-fulfillment') on conflict do nothing;
commit;
