begin;
-- Explicit opt-in, source possession, confirmed account and atomic field merge.
-- No historical anonymous capture is automatically considered owned.
create table if not exists public.spry_diagnostic_imports (
 source_event_id uuid primary key references public.spry_contact_events(id),
 client_id uuid not null references public.spry_clients(id),
 user_id uuid not null,
 source_snapshot jsonb not null check (jsonb_typeof(source_snapshot)='object'),
 source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
 consent_at timestamptz not null default now(),
 before_revision integer not null,
 after_revision integer not null check(after_revision=before_revision+1),
 merged_fields text[] not null check(merged_fields=array['goals']::text[])
);
alter table public.spry_diagnostic_imports enable row level security;
revoke all on public.spry_diagnostic_imports from public,anon,authenticated,service_role;

create or replace function public.spry_reuse_diagnostic(
 p_client uuid,p_user uuid,p_source uuid,p_proof_hash text,p_snapshot jsonb,
 p_snapshot_sha256 text,p_revision integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.spry_assessments%rowtype; e public.spry_contact_events%rowtype;
 goals_text text; result jsonb;
begin
 if p_proof_hash is null or p_proof_hash !~ '^[0-9a-f]{64}$'
 or p_snapshot_sha256 is null or p_snapshot_sha256 !~ '^[0-9a-f]{64}$'
 or p_revision is null then raise exception 'invalid diagnostic import'; end if;
 select * into a from public.spry_assessments where client_id=p_client for update;
 if not found or a.status<>'intake' or a.revision<>p_revision then raise exception 'intake unavailable'; end if;
 select * into e from public.spry_contact_events where id=p_source for update;
 if not found or e.kind<>'profile' or e.created_at<now()-interval '30 days'
 or e.created_at>now() or e.payload->'diagnostic_reuse'->>'proof_hash' is distinct from p_proof_hash
 or e.payload->'diagnostic_reuse'->>'version' is distinct from '1'
 or e.payload->'diagnostic_reuse'->'snapshot' is distinct from p_snapshot
 then raise exception 'source unavailable'; end if;
 if not exists(
  select 1 from public.spry_contacts c
  join auth.users u on u.id=p_user and lower(u.email)=c.email and u.email_confirmed_at is not null
  join public.spry_memberships m on m.user_id=u.id and m.client_id=p_client
  join public.spry_clients w on w.id=m.client_id and w.service_tier='assessment'
  join public.spry_orders o on o.contact_id=c.id and o.kind='assessment' and o.status='paid'
  where c.id=e.contact_id and c.client_id=p_client and c.stage<>'closed'
 ) then raise exception 'source unavailable'; end if;
 if exists(select 1 from public.spry_diagnostic_imports where source_event_id=p_source) then raise exception 'source already used'; end if;
 if p_snapshot->>'version' is distinct from '1'
 or coalesce(p_snapshot->>'tool','') not in ('discover','ai-readiness-assessment','ai-ecosystem-builder','industry-ai-opportunity-audit')
 or coalesce(p_snapshot->>'level','') not in ('beginner','intermediate','advanced')
 or jsonb_typeof(p_snapshot->'goals') is distinct from 'array'
 then raise exception 'invalid snapshot'; end if;
 if jsonb_array_length(p_snapshot->'goals') not between 1 and 6 then raise exception 'invalid goals'; end if;
 if exists(select 1 from jsonb_array_elements_text(p_snapshot->'goals') g(v) where v is null or v not in ('Save time','Build applications','Improve business operations','Create content','Learn AI','Organize executive or personal life'))
 or (select count(distinct v) from jsonb_array_elements_text(p_snapshot->'goals') g(v))<>jsonb_array_length(p_snapshot->'goals')
 then raise exception 'invalid goals'; end if;
 -- Preserve every manually supplied field. Experience level is context only;
 -- it does not answer the multi-part skills question.
 if coalesce(btrim(a.answers->>'goals'),'')<>'' then raise exception 'goals already answered'; end if;
 select string_agg(v,'; ' order by ordinal) into goals_text
 from jsonb_array_elements_text(p_snapshot->'goals') with ordinality g(v,ordinal);
 update public.spry_assessments set answers=jsonb_set(a.answers,'{goals}',to_jsonb(goals_text),true),
 revision=a.revision+1,updated_at=now()
 where client_id=p_client returning jsonb_build_object('answers',answers,'revision',revision) into result;
 insert into public.spry_diagnostic_imports(source_event_id,client_id,user_id,source_snapshot,source_sha256,before_revision,after_revision,merged_fields)
 values(p_source,p_client,p_user,p_snapshot,p_snapshot_sha256,a.revision,a.revision+1,array['goals']);
 insert into public.spry_funnel_audit(actor,action,target) values(p_user,'diagnostic_reuse',p_client);
 return result;
end $$;
revoke all on function public.spry_reuse_diagnostic(uuid,uuid,uuid,text,jsonb,text,integer) from public,anon,authenticated;
grant execute on function public.spry_reuse_diagnostic(uuid,uuid,uuid,text,jsonb,text,integer) to service_role;
commit;
