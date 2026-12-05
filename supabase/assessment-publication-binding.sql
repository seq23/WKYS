-- Additive; pause/drain before applying. Existing publications remain readable.
begin;
do $$ begin
 if not coalesce((select paused from public.spry_automation_settings where id),false)
 or exists(select 1 from public.spry_automation_jobs where kind='assessment_draft' and state='running')
 then raise exception 'pause and drain assessment workers first'; end if;
end $$;
create table public.spry_publication_review_bindings(
 review_id uuid primary key references public.spry_assessment_reviews(id),
 snapshot_id uuid references public.spry_assessment_research_snapshots(id),
 export_json jsonb not null check(jsonb_typeof(export_json)='object' and octet_length(export_json::text)<=200000),
 created_at timestamptz not null default now()
);
alter table public.spry_publication_review_bindings enable row level security;
revoke all on public.spry_publication_review_bindings from public,anon,authenticated,service_role;
grant select,insert on public.spry_publication_review_bindings to service_role;
create function public.spry_record_bound_publication_review(p_id uuid,p_report_sha256 text,p_proposal_sha256 text,p_approved boolean,p_verdict jsonb,p_snapshot uuid,p_export jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare cid uuid; rev integer; receipt uuid;
begin
 select client_id,assessment_revision into cid,rev from public.spry_ai_reservations where id=p_id and purpose='publication_review';
 if not found or p_export is null or jsonb_typeof(p_export) is distinct from 'object'
 or p_export->>'version' is distinct from '1'
 or p_export->>'report_sha256' is distinct from p_report_sha256
 or jsonb_typeof(p_export->'sections') is distinct from 'object'
 or jsonb_typeof(p_export->'financial_model') is distinct from 'object'
 or jsonb_typeof(p_export->'financial_inputs') is distinct from 'object'
 or jsonb_typeof(p_export->'evidence') is distinct from 'array'
 or octet_length(p_export::text)>200000 then raise exception 'invalid review snapshot'; end if;
 if p_snapshot is null then
  if jsonb_array_length(p_export->'evidence')<>0 then raise exception 'research snapshot required'; end if;
 elsif not exists(select 1 from public.spry_assessment_research_snapshots s where s.id=p_snapshot and s.client_id=cid and (s.draft_revision=rev-1 or exists(select 1 from public.spry_assessment_publications x where x.client_id=cid and x.research_snapshot_id=s.id)) and jsonb_array_length(s.source_records)=jsonb_array_length(p_export->'evidence') and not exists(select 1 from jsonb_array_elements(s.source_records) with ordinality as raw(record,n) join jsonb_array_elements(p_export->'evidence') with ordinality as projected(record,n) using(n) where raw.record->>'product' is distinct from projected.record->>'product' or raw.record->>'source_url' is distinct from projected.record->>'source_url' or raw.record->>'evidence_hash' is distinct from projected.record->>'evidence_hash' or raw.record->>'checked_at' is distinct from projected.record->>'checked_at'))
 then raise exception 'research evidence mismatch'; end if;
 receipt:=public.spry_record_assessment_review(p_id,p_report_sha256,p_proposal_sha256,p_approved,p_verdict);
 if receipt is distinct from p_id then raise exception 'review receipt rejected'; end if;
 insert into public.spry_publication_review_bindings(review_id,snapshot_id,export_json) values(p_id,p_snapshot,p_export) on conflict(review_id) do nothing;
 if not exists(select 1 from public.spry_publication_review_bindings where review_id=p_id and snapshot_id is not distinct from p_snapshot and export_json=p_export)
 then raise exception 'review snapshot conflict'; end if;
 return receipt;
end $$;
create function public.spry_guard_publication_binding() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.spry_publication_review_bindings b join public.spry_assessment_reviews v on v.id=b.review_id where b.review_id=new.review_id and v.client_id=new.client_id and v.purpose='publication_review' and v.verdict->>'verdict'='pass' and v.report_sha256=new.report_sha256 and b.snapshot_id is not distinct from new.research_snapshot_id and b.export_json=new.export_json)
 then raise exception 'exact reviewed publication snapshot required'; end if;
 return new;
end $$;
create trigger spry_guard_publication_binding before insert or update on public.spry_assessment_publications for each row execute function public.spry_guard_publication_binding();
revoke all on function public.spry_record_bound_publication_review(uuid,text,text,boolean,jsonb,uuid,jsonb),public.spry_guard_publication_binding() from public,anon,authenticated;
grant execute on function public.spry_record_bound_publication_review(uuid,text,text,boolean,jsonb,uuid,jsonb),public.spry_guard_publication_binding() to service_role;
commit;
