begin;
-- P7 deletion routine (PD65 step 4, PD68, PD143, PD144, PD146, V24), on top of retention-v7.sql and
-- file-deletion-v7.sql (both must run first). Additive: new tables and functions, one column, one trigger on the
-- deletion log. Nothing here changes what the two earlier migrations delete or when.
--  1. A per-order data key (PD146). The deletion log row that file-deletion-v7.sql writes for an order destroys that
--     order's key in the same transaction, on both deletion paths (the 14-day job and the early delete).
--  2. The proof record (PD68/PD143): one content-free row per paid Blueprint order, kept 7 years from purchase, then
--     deleted by the daily sweep, which fails if an expired record remains (Rule 0).
--  3. Paid intakes never submitted (PD65 step 4): answers deleted 30 days after the last edit.
--  4. The restore guard (PD144): after a database restore (a new cluster or timeline), the first caller re-erases every
--     order the deletion log marks deleted and destroys its key again, before anything is served.
--  5. Download receipts (PD66/PD68): first and latest download time per order, no IP, read by the daily reminder.
-- Every stage writes one row per real run to spry_deletion_runs.

create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());

create table public.spry_deletion_runs(
 id bigint generated always as identity primary key,
 ran_at timestamptz not null default now(),
 stage text not null check(stage in ('unsubmitted','proof','restore')),
 dry_run boolean not null,
 checked integer not null check(checked>=0), deleted integer not null check(deleted>=0), waiting integer not null check(waiting>=0)
);
alter table public.spry_deletion_runs enable row level security;
revoke all on public.spry_deletion_runs from public,anon,authenticated;
grant select on public.spry_deletion_runs to service_role;

-- 1. Per-order data key. Only ever a wrapped key (the wrapping secret lives in the app, never here). Service role
-- reaches it only through the two functions below; no update path exists, and the only delete is the deletion log's.
create table spry_private.order_keys(
 client_id uuid primary key references public.spry_clients(id) on delete cascade,
 wrapped_key text not null check(wrapped_key ~ '^v1\.[A-Za-z0-9_-]{40,255}$'),
 created_at timestamptz not null default now()
);
alter table spry_private.order_keys enable row level security;
revoke all on spry_private.order_keys from public,anon,authenticated,service_role;

-- Returns {state:'key',wrapped_key} (storing this key when none exists, so two racing writers get the same key back),
-- {state:'none'} when asked without a key to store, or {state:'destroyed'} once the order's files are deleted: such an
-- order never gets a key again.
create or replace function public.spry_order_key(p_client uuid,p_wrapped text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare k text;
begin
 if p_client is null then raise exception 'order required'; end if;
 if exists(select 1 from public.spry_file_deletions where client_id=p_client) then return jsonb_build_object('state','destroyed'); end if;
 if p_wrapped is not null then
  insert into spry_private.order_keys(client_id,wrapped_key) values(p_client,p_wrapped) on conflict(client_id) do nothing;
 end if;
 select wrapped_key into k from spry_private.order_keys where client_id=p_client;
 return case when k is null then jsonb_build_object('state','none') else jsonb_build_object('state','key','wrapped_key',k) end;
end $$;
revoke all on function public.spry_order_key(uuid,text) from public,anon,authenticated;
grant execute on function public.spry_order_key(uuid,text) to service_role;

-- 5. Download receipts: content-free (times and a count), one row per order.
create table public.spry_download_receipts(
 client_id uuid primary key references public.spry_clients(id) on delete cascade,
 first_at timestamptz not null default now(),
 latest_at timestamptz not null default now(),
 downloads integer not null default 1 check(downloads>0)
);
alter table public.spry_download_receipts enable row level security;
revoke all on public.spry_download_receipts from public,anon,authenticated;
grant select on public.spry_download_receipts to service_role;
create or replace function public.spry_record_download(p_client uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.spry_download_receipts;
begin
 if p_client is null or not exists(select 1 from public.spry_assessment_publications where client_id=p_client and files_deleted_at is null) then
  raise exception 'No delivered Blueprint to download';
 end if;
 insert into public.spry_download_receipts(client_id) values(p_client)
 on conflict(client_id) do update set latest_at=now(),downloads=public.spry_download_receipts.downloads+1
 returning * into r;
 return jsonb_build_object('first_at',r.first_at,'downloads',r.downloads);
end $$;
revoke all on function public.spry_record_download(uuid) from public,anon,authenticated;
grant execute on function public.spry_record_download(uuid) to service_role;

-- 2. The proof record. No answer text, no workflow titles, no business name, no Blueprint text, no email address:
-- every column is a date, a count, an id, a version, a hash or a code, and the json columns are shape-checked.
create table spry_private.proof_salt(id boolean primary key default true check(id),salt text not null);
insert into spry_private.proof_salt(salt) values(encode(extensions.gen_random_bytes(32),'hex'));
revoke all on spry_private.proof_salt from public,anon,authenticated,service_role;

create or replace function spry_private.proof_terms_ok(j jsonb) returns boolean language sql immutable set search_path='' as $$
 select jsonb_typeof(j)='array' and not exists(select 1 from jsonb_array_elements(j) e where
  jsonb_typeof(e)<>'object' or (select array_agg(k order by k) from jsonb_object_keys(e) k)<>array['at','doc','sha256','version']
  or coalesce(e->>'doc','') !~ '^[a-z_]{2,40}$' or coalesce(e->>'version','') !~ '^[A-Za-z0-9._-]{1,40}$'
  or coalesce(e->>'sha256','') !~ '^[0-9a-f]{64}$' or coalesce(e->>'at','') !~ '^\d{4}-\d{2}-\d{2}T')
$$;
create or replace function spry_private.proof_hashes_ok(j jsonb) returns boolean language sql immutable set search_path='' as $$
 select jsonb_typeof(j)='object' and not exists(select 1 from jsonb_each(j) e where
  e.key !~ '^[A-Za-z0-9._/-]{1,120}$' or jsonb_typeof(e.value)<>'string' or e.value#>>'{}' !~ '^[0-9a-f]{64}$')
$$;
create or replace function spry_private.proof_checks_ok(j jsonb) returns boolean language sql immutable set search_path='' as $$
 select jsonb_typeof(j)='object' and not exists(select 1 from jsonb_each(j) e where
  e.key !~ '^[a-z0-9_]{1,60}$' or jsonb_typeof(e.value)<>'object'
  or (select array_agg(k order by k) from jsonb_object_keys(e.value) k)<>array['flags','outcome']
  or coalesce(e.value->>'outcome','') not in ('pass','fail','flagged','cleared')
  or coalesce(e.value->>'flags','') !~ '^\d{1,4}$')
$$;

create table public.spry_proof_records(
 order_id uuid primary key,              -- no foreign key: the record outlives every other row for 7 years
 client_id uuid not null,
 blueprint_id text check(blueprint_id ~ '^[A-Z0-9-]{6,40}$'),
 buyer_type text check(buyer_type ~ '^[a-z_]{2,40}$'),
 email_sha256 text check(email_sha256 ~ '^[0-9a-f]{64}$'),
 purchased_at timestamptz not null,
 intake_submitted_at timestamptz,
 approved_at timestamptz,
 first_delivered_at timestamptz,
 latest_delivered_at timestamptz,
 first_download_at timestamptz,
 latest_download_at timestamptz,
 downloads integer not null default 0 check(downloads>=0),
 early_delete_at timestamptz,
 intake_deleted_at timestamptz,
 files_deleted_at timestamptz,
 key_destroyed_at timestamptz,
 accepted_terms jsonb not null default '[]' check(spry_private.proof_terms_ok(accepted_terms)),
 file_sha256 jsonb not null default '{}' check(spry_private.proof_hashes_ok(file_sha256)),
 engine_commit text check(engine_commit ~ '^[0-9a-f]{7,40}$'),
 notice_set_version text check(notice_set_version ~ '^[A-Za-z0-9._-]{1,40}$'),
 line_ids text[] not null default '{}' check(array_to_string(line_ids,',') ~ '^([a-z0-9_]{1,64}(,[a-z0-9_]{1,64})*)?$'),
 full_cards integer check(full_cards between 0 and 100),
 ranked_cards integer check(ranked_cards between 0 and 100),
 checks jsonb not null default '{}' check(spry_private.proof_checks_ok(checks)),
 order_status text not null check(order_status in ('paid','canceled','refunded','failed','pending')),
 legal_hold boolean not null default false,
 expires_at timestamptz generated always as (timezone('UTC',timezone('UTC',purchased_at)+interval '7 years')) stored,
 refreshed_at timestamptz not null default now()
);
create index spry_proof_records_client on public.spry_proof_records(client_id);
create index spry_proof_records_expiry on public.spry_proof_records(expires_at);
alter table public.spry_proof_records enable row level security;
revoke all on public.spry_proof_records from public,anon,authenticated;
grant select on public.spry_proof_records to service_role;

-- Writes or refreshes one order's record from rows the deletion routine keeps (orders, acceptances, approvals,
-- hashes, dates, the deletion log). Fields a later phase supplies (Blueprint ID, line ids, checks, card counts,
-- engine commit) are never overwritten with null here.
create or replace function spry_private.proof_refresh(p_order uuid) returns void
language plpgsql security definer set search_path='' as $$
declare ord_r record; v_client uuid; salt text;
begin
 select o.id,o.status,coalesce(o.paid_at,o.created_at) bought,sc.client_id,lower(btrim(sc.email)) email into ord_r
  from public.spry_orders o join public.spry_contacts sc on sc.id=o.contact_id
  where o.id=p_order and o.kind='assessment' and sc.client_id is not null;
 if not found then return; end if;
 v_client:=ord_r.client_id;
 select s.salt into salt from spry_private.proof_salt s where s.id;
 insert into public.spry_proof_records as r(order_id,client_id,email_sha256,purchased_at,approved_at,first_delivered_at,latest_delivered_at,
  first_download_at,latest_download_at,downloads,early_delete_at,intake_deleted_at,files_deleted_at,key_destroyed_at,accepted_terms,file_sha256,
  order_status,legal_hold,refreshed_at)
 select ord_r.id,v_client,case when ord_r.email is null then null else encode(extensions.digest(salt||':'||ord_r.email,'sha256'),'hex') end,ord_r.bought,
  (select max(a.approved_at) from public.spry_blueprint_approvals a where a.client_id=v_client),
  coalesce((select min(h.published_at) from public.spry_blueprint_publication_history h where h.client_id=v_client),p.published_at),
  p.published_at,dr.first_at,dr.latest_at,coalesce(dr.downloads,0),
  case when d.requested then d.deleted_at end,
  a.intake_purged_at,
  coalesce(p.files_deleted_at,d.deleted_at),
  case when d.client_id is not null and not exists(select 1 from spry_private.order_keys k where k.client_id=v_client) then d.deleted_at end,
  coalesce((select jsonb_agg(jsonb_build_object('doc','agreement_'||t.kind,'version',t.version::text,'sha256',
    case when t.body_hash ~ '^[0-9a-f]{64}$' then t.body_hash else encode(extensions.digest(t.body,'sha256'),'hex') end,
    'at',to_char(ac.accepted_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')) order by ac.accepted_at)
   from public.spry_agreement_acceptances ac join public.spry_agreement_templates t on t.id=ac.template_id where ac.order_id=ord_r.id),'[]'),
  coalesce((select jsonb_object_agg('blueprint_v'||h.revision,h.report_sha256) from public.spry_blueprint_publication_history h
    where h.client_id=v_client and h.report_sha256 ~ '^[0-9a-f]{64}$'),'{}'),
  ord_r.status,coalesce(cl.retention_hold,false),now()
 from (select 1) one
 left join public.spry_assessment_publications p on p.client_id=v_client
 left join public.spry_file_deletions d on d.client_id=v_client
 left join public.spry_download_receipts dr on dr.client_id=v_client
 left join public.spry_assessments a on a.client_id=v_client
 left join public.spry_clients cl on cl.id=v_client
 on conflict(order_id) do update set client_id=excluded.client_id,email_sha256=coalesce(excluded.email_sha256,r.email_sha256),
  approved_at=coalesce(excluded.approved_at,r.approved_at),first_delivered_at=coalesce(excluded.first_delivered_at,r.first_delivered_at),
  latest_delivered_at=coalesce(excluded.latest_delivered_at,r.latest_delivered_at),first_download_at=coalesce(excluded.first_download_at,r.first_download_at),
  latest_download_at=coalesce(excluded.latest_download_at,r.latest_download_at),downloads=greatest(excluded.downloads,r.downloads),
  early_delete_at=coalesce(excluded.early_delete_at,r.early_delete_at),intake_deleted_at=coalesce(excluded.intake_deleted_at,r.intake_deleted_at),
  files_deleted_at=coalesce(excluded.files_deleted_at,r.files_deleted_at),key_destroyed_at=coalesce(excluded.key_destroyed_at,r.key_destroyed_at),
  accepted_terms=case when excluded.accepted_terms='[]' then r.accepted_terms else excluded.accepted_terms end,
  file_sha256=r.file_sha256||excluded.file_sha256,order_status=excluded.order_status,legal_hold=excluded.legal_hold,refreshed_at=now();
end $$;
revoke all on function spry_private.proof_refresh(uuid) from public,anon,authenticated;

-- The deletion log row (both paths) destroys the order's key and records it, in the deleting transaction.
create or replace function spry_private.on_order_files_deleted() returns trigger
language plpgsql security definer set search_path='' as $$
declare o uuid;
begin
 delete from spry_private.order_keys where client_id=new.client_id;
 for o in select ord.id from public.spry_orders ord join public.spry_contacts sc on sc.id=ord.contact_id
  where sc.client_id=new.client_id and ord.kind='assessment' loop
  perform spry_private.proof_refresh(o);
 end loop;
 return new;
end $$;
revoke all on function spry_private.on_order_files_deleted() from public,anon,authenticated;
create trigger spry_file_deletion_destroys_key after insert on public.spry_file_deletions
 for each row execute function spry_private.on_order_files_deleted();

-- The daily proof sweep: refresh every paid order's record, delete records 7 years after purchase (a legal hold
-- waits), and fail if an expired record survives a real run.
create or replace function public.spry_proof_sweep(p_dry_run boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o uuid; n_checked integer:=0; n_deleted integer:=0; n_waiting integer:=0; left_over integer;
begin
 if p_dry_run is null then raise exception 'dry run flag required'; end if;
 if not p_dry_run and exists(select 1 from public.spry_deletion_runs where stage='proof' and not dry_run and ran_at>now()-interval '20 hours') then
  return jsonb_build_object('state','not_due');
 end if;
 for o in select ord.id from public.spry_orders ord join public.spry_contacts sc on sc.id=ord.contact_id
  where ord.kind='assessment' and ord.status in ('paid','refunded','canceled') and sc.client_id is not null loop
  n_checked:=n_checked+1;
  if not p_dry_run then perform spry_private.proof_refresh(o); end if;
 end loop;
 select count(*) filter(where not legal_hold),count(*) filter(where legal_hold) into n_deleted,n_waiting
  from public.spry_proof_records where expires_at<=now();
 if not p_dry_run then
  delete from public.spry_proof_records where expires_at<=now() and not legal_hold;
  select count(*) into left_over from public.spry_proof_records where expires_at<=now() and not legal_hold;
  if left_over>0 then raise exception 'PROOF_EXPIRED_REMAIN: % proof records past 7 years not deleted',left_over; end if;
 end if;
 insert into public.spry_deletion_runs(stage,dry_run,checked,deleted,waiting) values('proof',p_dry_run,n_checked,n_deleted,n_waiting);
 return jsonb_build_object('state','done','dry_run',p_dry_run,'checked',n_checked,'deleted',n_deleted,'waiting',n_waiting);
end $$;
revoke all on function public.spry_proof_sweep(boolean) from public,anon,authenticated;
grant execute on function public.spry_proof_sweep(boolean) to service_role;

-- 3. Paid intakes never submitted: answers deleted 30 days after the last edit (reminders on day 7 and day 23 come
-- from deletion-emails-v7.sql). A legal hold or an open dispute waits. The workspace and the paid order stay, so
-- the buyer can start again.
alter table public.spry_assessments add column if not exists autosave_deleted_at timestamptz;
create or replace function spry_private.unsubmitted_due(p_days integer) returns table(client_id uuid,blocked boolean)
language sql stable security definer set search_path='' as $$
 select a.client_id,
  coalesce(cl.retention_hold,false) or exists(select 1 from public.spry_contacts sc join public.spry_orders o on o.contact_id=sc.id
   join public.spry_financial_observations f on f.order_id=o.id where sc.client_id=a.client_id and f.dispute_state='open')
 from public.spry_assessments a join public.spry_clients cl on cl.id=a.client_id
 where a.status='intake' and a.answers<>'{}'::jsonb and a.updated_at<=now()-make_interval(days=>p_days)
  and exists(select 1 from public.spry_contacts sc join public.spry_orders o on o.contact_id=sc.id
   where sc.client_id=a.client_id and o.kind='assessment' and o.status='paid')
$$;
revoke all on function spry_private.unsubmitted_due(integer) from public,anon,authenticated;
create or replace function public.spry_purge_unsubmitted(p_dry_run boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare ids uuid[]; n_waiting integer; n_checked integer; left_over integer;
begin
 if p_dry_run is null then raise exception 'dry run flag required'; end if;
 if not p_dry_run and exists(select 1 from public.spry_deletion_runs where stage='unsubmitted' and not dry_run and ran_at>now()-interval '20 hours') then
  return jsonb_build_object('state','not_due');
 end if;
 select coalesce(array_agg(client_id) filter(where not blocked),'{}'),count(*) filter(where blocked) into ids,n_waiting from spry_private.unsubmitted_due(30);
 select count(*) into n_checked from public.spry_assessments where status='intake' and answers<>'{}'::jsonb;
 if not p_dry_run then
  perform set_config('spry.privacy_erasure','on',true);
  update public.spry_assessments set answers='{}',ai_consent_at=null,autosave_deleted_at=now() where client_id=any(ids);
  perform set_config('spry.privacy_erasure','',true);
  select count(*) into left_over from spry_private.unsubmitted_due(30) where not blocked;
  if left_over>0 then raise exception 'UNSUBMITTED_EXPIRED_REMAIN: % intakes past 30 days not deleted',left_over; end if;
 end if;
 insert into public.spry_deletion_runs(stage,dry_run,checked,deleted,waiting) values('unsubmitted',p_dry_run,n_checked,cardinality(ids),n_waiting);
 return jsonb_build_object('state','done','dry_run',p_dry_run,'checked',n_checked,'deleted',cardinality(ids),'waiting',n_waiting);
end $$;
revoke all on function public.spry_purge_unsubmitted(boolean) from public,anon,authenticated;
grant execute on function public.spry_purge_unsubmitted(boolean) to service_role;

-- 4. The restore guard. The cluster's identity (system identifier and timeline) changes on a restore into a new
-- cluster and on a point-in-time restore. On a change, every order the deletion log marks deleted whose files came
-- back is erased again (keeping its original deletion date), every logged order's key is destroyed again, and the
-- new identity is stored, all before the caller serves anything. An unreadable identity is 'unknown', never 'clean'.
create or replace function spry_private.cluster_identity() returns text language plpgsql stable security definer set search_path='' as $$
begin
 return (select system_identifier::text from pg_catalog.pg_control_system())||':'||(select timeline_id::text from pg_catalog.pg_control_checkpoint());
exception when others then return null;
end $$;
revoke all on function spry_private.cluster_identity() from public,anon,authenticated;
create table spry_private.restore_guard(
 id boolean primary key default true check(id),
 cluster_identity text not null,
 checked_at timestamptz not null default now(),
 repurged_at timestamptz
);
revoke all on spry_private.restore_guard from public,anon,authenticated,service_role;
do $$ begin
 if spry_private.cluster_identity() is null then raise exception 'RESTORE_GUARD_UNAVAILABLE: cluster identity unreadable'; end if;
 insert into spry_private.restore_guard(cluster_identity) values(spry_private.cluster_identity());
end $$;

create or replace function public.spry_restore_gate() returns jsonb
language plpgsql security definer set search_path='' as $$
declare ident text:=spry_private.cluster_identity(); g record; d record; n_log integer; n_re integer:=0; n_keys integer;
begin
 if ident is null then return jsonb_build_object('state','unknown'); end if;
 select * into g from spry_private.restore_guard where id for update;
 if not found then return jsonb_build_object('state','unknown'); end if;
 if g.cluster_identity=ident then return jsonb_build_object('state','clean'); end if;
 select count(*) into n_log from public.spry_file_deletions;
 for d in select f.client_id,f.deleted_at,f.requested from public.spry_file_deletions f
  join public.spry_assessment_publications p on p.client_id=f.client_id where p.files_deleted_at is null loop
  delete from public.spry_file_deletions where client_id=d.client_id;
  perform spry_private.erase_order_files(d.client_id,d.requested);
  update public.spry_file_deletions set deleted_at=d.deleted_at where client_id=d.client_id;
  n_re:=n_re+1;
 end loop;
 delete from spry_private.order_keys k using public.spry_file_deletions f where k.client_id=f.client_id;
 get diagnostics n_keys=row_count;
 update spry_private.restore_guard set cluster_identity=ident,checked_at=now(),repurged_at=now() where id;
 insert into public.spry_deletion_runs(stage,dry_run,checked,deleted,waiting) values('restore',false,n_log,n_re,0);
 return jsonb_build_object('state','repurged','checked',n_log,'reerased',n_re,'keys_destroyed',n_keys);
end $$;
revoke all on function public.spry_restore_gate() from public,anon,authenticated;
grant execute on function public.spry_restore_gate() to service_role;

-- What the portal shows a delivered order (PD66/PD67/V27): its own dates, from the same rules the purges apply, and
-- whether something makes it wait. Dates only; nothing from the Blueprint or the answers.
create or replace function public.spry_order_windows(p_client uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select case when p.client_id is null then null else jsonb_build_object(
  'applies',coalesce((select min(h.published_at) from public.spry_blueprint_publication_history h where h.client_id=p.client_id),p.published_at)>=rp.files_cutover_at,
  'delivered_at',p.published_at,
  'revision_until',p.published_at+interval '7 days',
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
revoke all on function public.spry_order_windows(uuid) from public,anon,authenticated;
grant execute on function public.spry_order_windows(uuid) to service_role;

insert into public.spry_schema_version(migration) values('deletion-routine-v7') on conflict do nothing;
commit;
