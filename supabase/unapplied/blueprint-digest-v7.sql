begin;
-- P5 founder cockpit review digest (frozen v7 design PD20, PD49, PD85, PD147). UNAPPLIED: written for the coordinator,
-- kept out of scripts/activation/acceptance-inventory.mjs; CI applies it only to the disposable database, after every
-- inventoried migration and fixture, and runs unapplied/blueprint-digest-v7-smoke.sql on it.
-- Additive: two tables, five functions, two triggers. No existing function is replaced.
--  1. spry_blueprint_digests: one digest per exact revision, written only by the server's service role from code
--     (server/blueprint-founder-digest.mjs). The database derives the flag list from the content's blocking ids and hashes
--     the content itself, so no caller can send its own count or hash.
--  2. Two-step approve: a trigger on spry_blueprint_approvals (every approval path inserts there: single, batch,
--     schedule) refuses an approval with no digest for that exact revision, and a flagged one unless a clearance naming
--     every flag id was recorded in an EARLIER transaction (a separate request), so a flagged order cannot be approved in
--     one click.
--  3. At delivery (the revision moves to releasing or published) a trigger deletes the digest's content and the
--     clearance notes for that customer; only counts, hashes and times remain (PD85, PD65 step 1).
--  4. The Stuck queue (PD147): open portal requests whose subject carries the form's "Step N" marker.

create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());

create table public.spry_blueprint_digests(
 client_id uuid not null references public.spry_clients(id) on delete cascade,
 revision integer not null check(revision>=1),
 report_sha256 text not null check(report_sha256 ~ '^[a-f0-9]{64}$'),
 digest_sha256 text not null check(digest_sha256 ~ '^[a-f0-9]{64}$'),
 content jsonb check(content is null or jsonb_typeof(content)='object'),
 flag_ids text[] not null default '{}' check(cardinality(flag_ids)<=2000),
 counts jsonb not null default '{}'::jsonb check(jsonb_typeof(counts)='object'),
 built_at timestamptz not null default now(),
 content_deleted_at timestamptz,
 primary key(client_id,revision),
 check((content is null)=(content_deleted_at is not null))
);
create table public.spry_blueprint_digest_clearances(
 client_id uuid not null,revision integer not null,
 digest_sha256 text not null check(digest_sha256 ~ '^[a-f0-9]{64}$'),
 flag_ids text[] not null check(cardinality(flag_ids)>=1),
 note text check(note is null or char_length(btrim(note)) between 8 and 500),
 actor uuid not null,
 cleared_at timestamptz not null default now(),
 primary key(client_id,revision,digest_sha256),
 foreign key(client_id,revision) references public.spry_blueprint_digests(client_id,revision) on delete cascade
);
alter table public.spry_blueprint_digests enable row level security;
alter table public.spry_blueprint_digest_clearances enable row level security;
revoke all on public.spry_blueprint_digests,public.spry_blueprint_digest_clearances from public,anon,authenticated;

-- Service role only: the server stores the digest it built from the revision's own records.
create function public.spry_blueprint_digest_put(p_client uuid,p_revision integer,p_report_sha256 text,p_content jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype;d public.spry_blueprint_digests%rowtype;sha text;ids text[];
begin
 if p_content is null or jsonb_typeof(p_content)<>'object' or jsonb_typeof(p_content->'blocking')<>'array' or jsonb_typeof(coalesce(p_content->'counts','{}'::jsonb))<>'object' then
  raise exception 'DIGEST_INVALID: content must be an object with a blocking array';end if;
 select r0.* into r from public.spry_blueprint_current b join public.spry_blueprint_revisions r0 on (r0.client_id,r0.revision)=(b.client_id,b.revision) where b.client_id=p_client;
 if not found or r.revision is distinct from p_revision or r.report_sha256 is distinct from p_report_sha256 then raise exception 'DIGEST_STALE: not the current exact revision';end if;
 if r.state not in ('needs_qa','ready_for_founder_review','held') then raise exception 'DIGEST_DELIVERED: no digest content after approval or delivery';end if;
 select coalesce(array_agg(distinct e->>'id' order by e->>'id'),'{}') into ids from jsonb_array_elements(p_content->'blocking') e;
 if exists(select 1 from unnest(ids) i where i is null or i !~ '^[a-z0-9_]{1,40}:[a-f0-9]{8}$') then raise exception 'DIGEST_INVALID: every blocking item needs a stable id';end if;
 sha:=encode(sha256(convert_to(p_content::text,'UTF8')),'hex');
 select * into d from public.spry_blueprint_digests where client_id=p_client and revision=p_revision for update;
 if found and d.content is null then raise exception 'DIGEST_DELIVERED: content was deleted at delivery';end if;
 insert into public.spry_blueprint_digests(client_id,revision,report_sha256,digest_sha256,content,flag_ids,counts)
 values(p_client,p_revision,p_report_sha256,sha,p_content,ids,coalesce(p_content->'counts','{}'::jsonb))
 on conflict(client_id,revision) do update set report_sha256=excluded.report_sha256,digest_sha256=excluded.digest_sha256,content=excluded.content,
  flag_ids=excluded.flag_ids,counts=excluded.counts,built_at=case when public.spry_blueprint_digests.digest_sha256=excluded.digest_sha256 then public.spry_blueprint_digests.built_at else now() end;
 return jsonb_build_object('digest_sha256',sha,'flag_count',cardinality(ids),
  'cleared',exists(select 1 from public.spry_blueprint_digest_clearances c where c.client_id=p_client and c.revision=p_revision and c.digest_sha256=sha and c.flag_ids@>ids));
end $$;

-- Owner (MFA) step one of a flagged approval: tick every flag of the exact digest, with one note.
create function public.spry_blueprint_digest_clear(p_client uuid,p_revision integer,p_digest_sha256 text,p_flag_ids text[],p_note text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.spry_blueprint_digests%rowtype;given text[];
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select * into d from public.spry_blueprint_digests where client_id=p_client and revision=p_revision for update;
 if not found or d.content is null or d.digest_sha256 is distinct from p_digest_sha256 then raise exception 'DIGEST_STALE: reload the digest';end if;
 if cardinality(d.flag_ids)=0 then raise exception 'DIGEST_CLEAN: nothing to clear';end if;
 select coalesce(array_agg(distinct x order by x),'{}') into given from unnest(coalesce(p_flag_ids,'{}')) x;
 if given is distinct from d.flag_ids then raise exception 'DIGEST_FLAGS_UNTICKED: tick every flag before clearing';end if;
 if p_note is null or char_length(btrim(p_note)) not between 8 and 500 or p_note ~ '[<>[:cntrl:]]' then raise exception 'A safe note of 8-500 characters is required';end if;
 insert into public.spry_blueprint_digest_clearances(client_id,revision,digest_sha256,flag_ids,note,actor)
 values(p_client,p_revision,d.digest_sha256,d.flag_ids,btrim(p_note),auth.uid())
 on conflict(client_id,revision,digest_sha256) do update set flag_ids=excluded.flag_ids,note=excluded.note,actor=excluded.actor,cleared_at=now();
 return jsonb_build_object('cleared',true,'flag_count',cardinality(d.flag_ids));
end $$;

-- Owner read: the current revision's digest; after delivery, counts only.
create function public.spry_blueprint_digest_get(p_client uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare d public.spry_blueprint_digests%rowtype;
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 select x.* into d from public.spry_blueprint_digests x join public.spry_blueprint_current b on b.client_id=x.client_id and b.revision=x.revision where x.client_id=p_client;
 if not found then return null;end if;
 return jsonb_build_object('revision',d.revision,'report_sha256',d.report_sha256,'digest_sha256',d.digest_sha256,'content',d.content,'flag_count',cardinality(d.flag_ids),
  'counts',d.counts,'built_at',d.built_at,'content_deleted_at',d.content_deleted_at,
  'cleared',exists(select 1 from public.spry_blueprint_digest_clearances c where c.client_id=d.client_id and c.revision=d.revision and c.digest_sha256=d.digest_sha256 and c.flag_ids@>d.flag_ids));
end $$;

-- Owner read: PD147 Stuck queue rows (the server computes the reply-aim clock).
create function public.spry_blueprint_stuck_queue()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'client_id',q.client_id,'customer',c.name,'subject',q.subject,'message',q.message,'status',q.status,'created_at',q.created_at) order by q.created_at)
  from public.spry_portal_requests q left join public.spry_clients c on c.id=q.client_id
  where q.status in ('open','in_progress') and q.subject ~* '^\s*step\s*[0-9]{1,3}\M'),'[]'::jsonb);
end $$;

-- The two-step gate on every approval path.
create function public.spry_blueprint_digest_gate()
returns trigger language plpgsql security definer set search_path='' as $$
declare d public.spry_blueprint_digests%rowtype;
begin
 select * into d from public.spry_blueprint_digests where client_id=new.client_id and revision=new.revision;
 if not found or d.content is null or d.report_sha256 is distinct from new.report_sha256 then
  raise exception 'DIGEST_MISSING: open the cockpit digest for this exact revision before approval';end if;
 if cardinality(d.flag_ids)>0 and not exists(select 1 from public.spry_blueprint_digest_clearances c
   where c.client_id=d.client_id and c.revision=d.revision and c.digest_sha256=d.digest_sha256 and c.flag_ids@>d.flag_ids and c.cleared_at<now()) then
  raise exception 'DIGEST_FLAGGED: a flagged order is approved in two steps: clear each flag in its digest, then approve';end if;
 return new;
end $$;
create trigger spry_blueprint_digest_gate before insert on public.spry_blueprint_approvals for each row execute function public.spry_blueprint_digest_gate();

-- Delivery deletes the digest content (PD85): counts, hashes and times stay as the record.
create function public.spry_blueprint_digest_purge()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.spry_blueprint_digests set content=null,content_deleted_at=now() where client_id=new.client_id and content is not null;
 update public.spry_blueprint_digest_clearances set note=null where client_id=new.client_id and note is not null;
 return new;
end $$;
create trigger spry_blueprint_digest_purge after update of state on public.spry_blueprint_revisions
 for each row when (new.state in ('releasing','published') and old.state is distinct from new.state) execute function public.spry_blueprint_digest_purge();

revoke all on function public.spry_blueprint_digest_put(uuid,integer,text,jsonb),public.spry_blueprint_digest_clear(uuid,integer,text,text[],text),
 public.spry_blueprint_digest_get(uuid),public.spry_blueprint_stuck_queue(),public.spry_blueprint_digest_gate(),public.spry_blueprint_digest_purge() from public,anon,authenticated;
grant execute on function public.spry_blueprint_digest_put(uuid,integer,text,jsonb) to service_role;
grant execute on function public.spry_blueprint_digest_clear(uuid,integer,text,text[],text),public.spry_blueprint_digest_get(uuid),public.spry_blueprint_stuck_queue() to authenticated;

insert into public.spry_schema_version(migration) values('blueprint-digest-v7') on conflict do nothing;
commit;
