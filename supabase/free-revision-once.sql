-- WKYS: one free revision, asked within 7 days of the FIRST delivery (refund policy 2026-12-06-v3, her words 5 Dec 2026:
-- "ok free revision in up to one week"). spry_order_windows dated revision_until from the latest publication, so a revised
-- delivery showed the buyer a second "Your free revision is included. Ask by ..." (found 20 Dec 2026 before the revision walk).
-- Now: revision_until = first delivery + 7 days (the first publication in the history, else this one), and revision_used = a
-- client revision was started for this order (a "Client revision requested" change note, server/blueprint-founder.mjs).
-- Files and intake dates still run from the latest delivery, as before. Read-only function; no row changes. Re-runnable.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
create or replace function public.spry_order_windows(p_client uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select case when p.client_id is null then null else jsonb_build_object(
  'applies',coalesce((select min(h.published_at) from public.spry_blueprint_publication_history h where h.client_id=p.client_id),p.published_at)>=rp.files_cutover_at,
  'delivered_at',p.published_at,
  'revision_until',least(p.published_at,coalesce((select min(h.published_at) from public.spry_blueprint_publication_history h where h.client_id=p.client_id),p.published_at))+interval '7 days',
  'revision_used',exists(select 1 from public.spry_blueprint_revisions r where r.client_id=p.client_id and r.change_note ilike 'Client revision requested%'),
  'files_delete_on',p.published_at+interval '14 days',
  'intake_delete_on',case when a.intake_purged_at is null then p.published_at+case when p.published_at>=rp.cutover_at then interval '7 days' else interval '90 days' end end,
  'intake_deleted_at',a.intake_purged_at,
  'waiting',spry_private.file_deletion_blocked(p.client_id),
  'downloaded_at',(select dr.latest_at from public.spry_download_receipts dr where dr.client_id=p.client_id and dr.latest_at>=p.published_at)) end
 from public.spry_retention_policy rp
 left join public.spry_assessment_publications p on p.client_id=p_client and p.files_deleted_at is null
 left join public.spry_assessments a on a.client_id=p_client
 where rp.id
$$;
insert into public.spry_schema_version(migration) values('free-revision-once') on conflict do nothing;
commit;
