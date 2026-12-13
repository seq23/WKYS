begin;
-- P6 Blueprint ID (frozen v7 design PD142). UNAPPLIED: written for the coordinator, kept out of
-- scripts/activation/acceptance-inventory.mjs; CI applies it only to the disposable database and runs
-- unapplied/blueprint-id-v7-smoke.sql on it.
--  1. spry_assessment_publications.blueprint_id: minted by the database once per Blueprint, at its first publication,
--     from pgcrypto's CSPRNG (12 characters, no look-alikes; the same shape as server/plan-facts.mjs newBlueprintId),
--     never derived from content. A caller cannot choose it: an insert always mints, and every later write (a revision,
--     the deletion placeholder) keeps the stored ID. Orders published before this migration keep none, so their
--     re-download says so instead of printing an ID their delivered PDF never carried.
--  2. spry_private.proof_refresh copies the publication's ID into spry_proof_records.blueprint_id and never replaces
--     one already recorded (the record outlives the publication).

create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());

alter table public.spry_assessment_publications add column if not exists blueprint_id text
 check(blueprint_id ~ '^BP-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$');
create unique index if not exists spry_assessment_publications_blueprint_id on public.spry_assessment_publications(blueprint_id) where blueprint_id is not null;

create or replace function spry_private.new_blueprint_id() returns text
language plpgsql volatile set search_path='' as $$
declare alphabet constant text:='23456789ABCDEFGHJKMNPQRSTUVWXYZ'; buf bytea; b int; s text:=''; i int;
begin
 while length(s)<12 loop
  buf:=extensions.gen_random_bytes(24);
  for i in 0..23 loop
   b:=get_byte(buf,i);
   -- 248 = 31*8: bytes above it are dropped so every character is equally likely (no modulo bias).
   if b<248 and length(s)<12 then s:=s||substr(alphabet,(b%31)+1,1); end if;
  end loop;
 end loop;
 return 'BP-'||substr(s,1,4)||'-'||substr(s,5,4)||'-'||substr(s,9,4);
end $$;
revoke all on function spry_private.new_blueprint_id() from public,anon,authenticated;

create or replace function spry_private.keep_blueprint_id() returns trigger
language plpgsql security definer set search_path='' as $$
declare tries int:=0;
begin
 if tg_op='INSERT' then
  loop
   new.blueprint_id:=spry_private.new_blueprint_id();
   exit when not exists(select 1 from public.spry_assessment_publications p where p.blueprint_id=new.blueprint_id);
   tries:=tries+1; if tries>5 then raise exception 'BLUEPRINT_ID_UNAVAILABLE'; end if;
  end loop;
 else
  new.blueprint_id:=old.blueprint_id;
 end if;
 return new;
end $$;
revoke all on function spry_private.keep_blueprint_id() from public,anon,authenticated;
drop trigger if exists spry_publication_blueprint_id on public.spry_assessment_publications;
create trigger spry_publication_blueprint_id before insert or update on public.spry_assessment_publications
 for each row execute function spry_private.keep_blueprint_id();

-- The proof record carries the ID (deletion-routine-v7.sql's function, plus blueprint_id; nothing else changed).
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
 insert into public.spry_proof_records as r(order_id,client_id,blueprint_id,email_sha256,purchased_at,approved_at,first_delivered_at,latest_delivered_at,
  first_download_at,latest_download_at,downloads,early_delete_at,intake_deleted_at,files_deleted_at,key_destroyed_at,accepted_terms,file_sha256,
  order_status,legal_hold,refreshed_at)
 select ord_r.id,v_client,p.blueprint_id,case when ord_r.email is null then null else encode(extensions.digest(salt||':'||ord_r.email,'sha256'),'hex') end,ord_r.bought,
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
 on conflict(order_id) do update set client_id=excluded.client_id,blueprint_id=coalesce(r.blueprint_id,excluded.blueprint_id),email_sha256=coalesce(excluded.email_sha256,r.email_sha256),
  approved_at=coalesce(excluded.approved_at,r.approved_at),first_delivered_at=coalesce(excluded.first_delivered_at,r.first_delivered_at),
  latest_delivered_at=coalesce(excluded.latest_delivered_at,r.latest_delivered_at),first_download_at=coalesce(excluded.first_download_at,r.first_download_at),
  latest_download_at=coalesce(excluded.latest_download_at,r.latest_download_at),downloads=greatest(excluded.downloads,r.downloads),
  early_delete_at=coalesce(excluded.early_delete_at,r.early_delete_at),intake_deleted_at=coalesce(excluded.intake_deleted_at,r.intake_deleted_at),
  files_deleted_at=coalesce(excluded.files_deleted_at,r.files_deleted_at),key_destroyed_at=coalesce(excluded.key_destroyed_at,r.key_destroyed_at),
  accepted_terms=case when excluded.accepted_terms='[]' then r.accepted_terms else excluded.accepted_terms end,
  file_sha256=r.file_sha256||excluded.file_sha256,order_status=excluded.order_status,legal_hold=excluded.legal_hold,refreshed_at=now();
end $$;
revoke all on function spry_private.proof_refresh(uuid) from public,anon,authenticated;

insert into public.spry_schema_version(migration) values('blueprint-id-v7') on conflict do nothing;
commit;
