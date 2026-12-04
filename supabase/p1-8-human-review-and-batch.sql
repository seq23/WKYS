-- WKYS P1.8: strict, positive human release gate and bounded exact-revision bulk sign-off.
-- ADDITIVE migration. Apply after P1.7 and all P1.4A migrations; pause and drain
-- assessment workers first. Do not execute against production without authorization.
begin;
do $$ begin
 if exists(select 1 from public.spry_automation_jobs where kind='assessment_draft' and state='running') then
  raise exception 'Drain assessment draft workers before installing the P1.8 human gate';
 end if;
end $$;

-- Historical AUTO policy versions remain immutable, but no NEW policy can enable it.
alter table public.spry_blueprint_policy_versions
 add constraint spry_blueprint_p18_manual_only check (editorial_mode='MANUAL_ALL') not valid;

-- Always create a latest manual policy and invalidate unpublished sign-offs. This is
-- intentional: do not retroactively treat a previously auto-approved revision as human-reviewed.
insert into public.spry_blueprint_policy_versions(margin_bps,editorial_mode,global_pause,actor,reason)
select margin_bps,'MANUAL_ALL',global_pause,null,'P1.8 migration: manual review mandatory for every new Blueprint'
from public.spry_blueprint_policy_versions order by version desc limit 1;

delete from public.spry_blueprint_approvals approval using public.spry_blueprint_current cur,
 public.spry_blueprint_revisions r
where (r.client_id,r.revision)=(cur.client_id,cur.revision)
 and (approval.client_id,approval.revision)=(cur.client_id,cur.revision)
 and r.state not in ('published','releasing');
update public.spry_blueprint_revisions r set
 review_id=null,proposal_review_id=null,
 state=case when r.state in ('approved','ready_for_founder_review') then 'needs_qa' else r.state end
from public.spry_blueprint_current cur
where (r.client_id,r.revision)=(cur.client_id,cur.revision)
 and r.state not in ('published','releasing');

-- Fail closed regardless of service-role eligibility, legacy AUTO flags or orchestration.
create or replace function public.spry_blueprint_auto_publish(p_client uuid,p_revision integer)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 return false;
end $$;

-- Existing publication-binding trigger validates QA/revision/policy/hold; this
-- additional trigger requires an actual authenticated founder as signer.
create function public.spry_p18_human_publication_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not exists(
  select 1 from public.spry_blueprint_current cur
  join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
  join public.spry_blueprint_approvals ap on (ap.client_id,ap.revision)=(r.client_id,r.revision)
  join public.spry_blueprint_owners owners on owners.user_id=ap.actor
  join public.spry_founders founders on founders.user_id=ap.actor
  join public.spry_blueprint_policy_versions policy on policy.version=ap.policy_version
  where cur.client_id=new.client_id and r.state='releasing'
  and ap.actor is not null and ap.mechanism='OWNER'
  and policy.editorial_mode='MANUAL_ALL'
  and ap.policy_version=(select max(version) from public.spry_blueprint_policy_versions)
  and not policy.global_pause
  and r.report_sha256=new.report_sha256 and r.report=new.report
  and r.export_json=new.export_json and r.review_id=new.review_id
  and ap.report_sha256=r.report_sha256 and ap.export_sha256=r.export_sha256
  and ap.proposal_sha256=r.proposal_sha256 and ap.review_id=r.review_id
  and ap.proposal_review_id is not distinct from r.proposal_review_id
 ) then raise exception 'Authenticated human approval of the exact independently reviewed Blueprint is required';
 end if;
 return new;
end $$;
create trigger spry_p18_human_publication_insert before insert on public.spry_assessment_publications
 for each row execute function public.spry_p18_human_publication_guard();
create trigger spry_p18_human_publication_update before update of report,report_sha256,export_json,review_id on public.spry_assessment_publications
 for each row execute function public.spry_p18_human_publication_guard();

-- Avoid an AUTO approval, even if an old internal process tries a direct write.
create function public.spry_p18_human_approval_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.actor is null or new.mechanism<>'OWNER' or not exists(
 select 1 from public.spry_blueprint_owners owner where owner.user_id=new.actor
 ) then raise exception 'Human founder signer required; automatic approval forbidden';end if;
 return new;
end $$;
create trigger spry_p18_human_approval_insert before insert on public.spry_blueprint_approvals
 for each row execute function public.spry_p18_human_approval_guard();

-- Optional owner-authored note. It is NOT one of the 19 Blueprint sections.
-- It becomes visible to the buyer only as part of the exact published snapshot.
create table public.spry_blueprint_owner_notes(
 client_id uuid not null, revision integer not null,
 report_sha256 text not null check(report_sha256 ~ '^[a-f0-9]{64}$'),
 note text not null check(length(note) between 1 and 2000),
 actor uuid not null references auth.users(id), updated_at timestamptz not null default now(),
 primary key(client_id,revision),
 foreign key(client_id,revision) references public.spry_blueprint_revisions(client_id,revision)
);
create table public.spry_blueprint_owner_note_events(
 id bigint generated always as identity primary key,
 client_id uuid not null references public.spry_clients(id), revision integer not null,
 actor uuid not null references auth.users(id), action text not null check(action in ('save','clear')),
 note text, created_at timestamptz not null default now()
);
create trigger spry_blueprint_owner_note_events_immutable before update or delete
 on public.spry_blueprint_owner_note_events for each row
 execute function public.spry_blueprint_history_immutable();
revoke all on public.spry_blueprint_owner_notes,public.spry_blueprint_owner_note_events from public,anon,authenticated;

create function public.spry_blueprint_note_get(p_client uuid,p_revision integer)
returns text language plpgsql stable security definer set search_path='' as $$
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'MFA founder authorization required';end if;
 return (select n.note from public.spry_blueprint_owner_notes n
  join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(n.client_id,n.revision)
  where n.client_id=p_client and n.revision=p_revision and n.report_sha256=r.report_sha256);
end $$;
create function public.spry_blueprint_note_save(p_client uuid,p_revision integer,p_note text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype; clean_note text:=nullif(btrim(coalesce(p_note,'')),'');
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'MFA founder authorization required';end if;
 if length(coalesce(p_note,''))>2000 or replace(replace(coalesce(p_note,''),E'\n',''),E'\t','') ~ '[[:cntrl:]]' then
  raise exception 'Owner note must be optional plain text, up to 2000 characters';end if;
 perform pg_advisory_xact_lock(124914,11);
 select v.* into r from public.spry_blueprint_current c
 join public.spry_blueprint_revisions v on (v.client_id,v.revision)=(c.client_id,c.revision)
 where c.client_id=p_client for update of c;
 if not found or r.revision<>p_revision or r.state in ('published','releasing','rejected') then
  raise exception 'Owner note cannot modify a stale or published Blueprint';end if;
 if clean_note is null then
  delete from public.spry_blueprint_owner_notes where client_id=p_client and revision=p_revision;
 else
  insert into public.spry_blueprint_owner_notes(client_id,revision,report_sha256,note,actor)
  values(p_client,p_revision,r.report_sha256,clean_note,auth.uid())
  on conflict(client_id,revision) do update set note=excluded.note,actor=excluded.actor,
   updated_at=now(),report_sha256=excluded.report_sha256;
 end if;
 -- Note edits after sign-off invalidate that sign-off but preserve canonical AI QA.
 delete from public.spry_blueprint_approvals where client_id=p_client and revision=p_revision;
 if r.state='approved' then
  update public.spry_blueprint_revisions set state='ready_for_founder_review'
  where client_id=p_client and revision=p_revision;
 end if;
 insert into public.spry_blueprint_owner_note_events(client_id,revision,actor,action,note)
 values(p_client,p_revision,auth.uid(),case when clean_note is null then 'clear' else 'save' end,clean_note);
 return jsonb_build_object('saved',true,'has_note',clean_note is not null,'approval_invalidated',r.state='approved');
end $$;
revoke all on function public.spry_blueprint_note_get(uuid,integer) from public,anon,authenticated;
revoke all on function public.spry_blueprint_note_save(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.spry_blueprint_note_get(uuid,integer) to authenticated;
grant execute on function public.spry_blueprint_note_save(uuid,integer,text) to authenticated;

alter table public.spry_assessment_publications add column owner_notes text;
alter table public.spry_blueprint_publication_history add column owner_notes text;
-- The optional customer-visible note is frozen with the published snapshot.
-- Authorized corrections take the existing new-revision publication path, not
-- a direct update of owner_notes on an already published report.
create function public.spry_p18_owner_note_snapshot_immutable() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.owner_notes is distinct from old.owner_notes then
  raise exception 'Published owner note is immutable; create a controlled correction';
 end if;
 return new;
end $$;
create trigger spry_p18_owner_note_snapshot_immutable before update of owner_notes
 on public.spry_assessment_publications for each row
 execute function public.spry_p18_owner_note_snapshot_immutable();
-- Name sorts before the existing safety triggers. The canonical report is never changed.
create function public.spry_p18_a_copy_owner_note() returns trigger
 language plpgsql security definer set search_path='' as $$
declare r public.spry_blueprint_revisions%rowtype;
begin
 select v.* into r from public.spry_blueprint_current c
 join public.spry_blueprint_revisions v on (v.client_id,v.revision)=(c.client_id,c.revision)
 where c.client_id=new.client_id and v.state='releasing';
 if not found or r.report_sha256<>new.report_sha256 then
  raise exception 'Owner note publication requires the exact releasing revision';end if;
 new.owner_notes=(select n.note from public.spry_blueprint_owner_notes n
  where n.client_id=new.client_id and n.revision=r.revision and n.report_sha256=r.report_sha256);
 return new;
end $$;
create trigger spry_p18_a_copy_owner_note before insert or update of report,report_sha256,export_json,review_id
 on public.spry_assessment_publications for each row
 execute function public.spry_p18_a_copy_owner_note();
create function public.spry_p18_a_history_owner_note() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 new.owner_notes=(select p.owner_notes from public.spry_assessment_publications p
  where p.client_id=new.client_id and p.report_sha256=new.report_sha256);
 return new;
end $$;
create trigger spry_p18_a_history_owner_note before insert on public.spry_blueprint_publication_history
 for each row execute function public.spry_p18_a_history_owner_note();

-- Exact revision and SHA are supplied from the session-reviewed dashboard list.
-- Each selected item is reverified against the database under its current lock.
-- A single failure rolls back the ENTIRE batch: no partial release masquerading
-- as a successful operation. Size is bounded, IDs are unique, and delivery is
-- always separately acknowledged by the owner.
create function public.spry_blueprint_approve_batch(p_items jsonb,p_release boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare entry jsonb; n integer; c uuid; rev integer; digest text; seen uuid[]='{}'::uuid[];
  out jsonb='[]'::jsonb; current_r public.spry_blueprint_revisions%rowtype;
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'MFA founder authorization required';end if;
 if jsonb_typeof(p_items)<>'array' then raise exception 'Review selections must be an array';end if;
 n=jsonb_array_length(p_items);if n<1 or n>25 then raise exception 'Batch size must be 1 through 25';end if;
 if p_release is null then raise exception 'Choose approval or approval and publication explicitly';end if;
 perform pg_advisory_xact_lock(124914,11);
 for entry in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(entry)<>'object' or entry->>'reviewed' <> 'true'
   or entry->>'client_id' is null or entry->>'revision' is null
   or entry->>'report_sha256' !~ '^[a-f0-9]{64}$' then
   raise exception 'Every exact revision must be explicitly reviewed and selected';
  end if;
  c=(entry->>'client_id')::uuid;rev=(entry->>'revision')::integer;digest=entry->>'report_sha256';
  if c=any(seen) then raise exception 'Duplicate customer in batch';end if;
  seen=array_append(seen,c);
  select r.* into current_r from public.spry_blueprint_current b
   join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(b.client_id,b.revision)
   where b.client_id=c for update of b;
  if not found or current_r.revision<>rev or current_r.report_sha256<>digest
    or current_r.state<>'ready_for_founder_review' then
    raise exception 'Stale or ineligible revision in bulk approval';
  end if;
  perform public.spry_blueprint_approve(c,rev);
  if p_release then perform public.spry_blueprint_release(c,rev);end if;
  out=out||jsonb_build_array(jsonb_build_object('client_id',c,'revision',rev,'report_sha256',digest,
   'status',case when p_release then 'published' else 'approved' end));
 end loop;
 return jsonb_build_object('count',n,'released',p_release,'results',out,'actor',auth.uid());
end $$;
revoke all on function public.spry_blueprint_approve_batch(jsonb,boolean) from public,anon,authenticated;
grant execute on function public.spry_blueprint_approve_batch(jsonb,boolean) to authenticated;
commit;
