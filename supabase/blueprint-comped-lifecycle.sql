-- WKYS: a TEST100 (comped) Blueprint buyer gets the two service emails a paid buyer gets: "intake received" and
-- "Blueprint ready" (20 Dec 2026, her TEST100 order: published 8:42 AM, no email; "i dont see the customer email where is
-- it?"). blueprint-comped-fulfillment.sql opened the fulfillment functions to status='comped' but not the lifecycle
-- view, whose assessment_paid reads only status='paid' orders.
-- Scope: only those two kinds. Consultation, implementation and proposal follow-ups keep the paid check: a free grant is
-- never sales revenue (same line as blueprint-comped-fulfillment.sql).
-- Additive and re-runnable: the view is read from the live database (pg_get_viewdef) and, inside each of the two kinds
-- only, "(b.assessment_paid IS NOT NULL)" gains "or a comped assessment order". Already applied is a no-op; a missing
-- anchor rolls the whole file back. Same columns, security_invoker kept, grants kept. One schema_version row.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
do $$
declare d text; n text; k text; i int; j int;
 paid constant text:='(b.assessment_paid IS NOT NULL)';
 rep constant text:='((b.assessment_paid IS NOT NULL) OR (EXISTS (SELECT 1 FROM public.spry_orders oc WHERE oc.contact_id = b.id AND oc.kind = ''assessment''::text AND oc.status = ''comped''::text)))';
begin
 d:=pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,false);
 if position('oc.status' in d)>0 then return;end if;
 n:=d;
 foreach k in array array['(''intake_received''::text,','(''blueprint_ready''::text,'] loop
  i:=position(k in n);
  if i=0 then raise exception 'blueprint-comped-lifecycle: spry_lifecycle_eligible lacks %',k;end if;
  j:=position(paid in substr(n,i));
  if j=0 or j>400 then raise exception 'blueprint-comped-lifecycle: no paid check right after %',k;end if;
  n:=substr(n,1,i+j-2)||rep||substr(n,i+j-1+length(paid));
 end loop;
 execute 'create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as '||n;
end $$;
insert into public.spry_schema_version(migration) values('blueprint-comped-lifecycle') on conflict do nothing;
commit;
