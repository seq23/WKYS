-- WKYS: publishing a revised Blueprint marks the change requests it answers as resolved (live walk 21 Dec 2026: revision 6 was
-- published and the customer still saw every request as "Open"; nothing in the system ever closed one). Only requests with the
-- free-revision subject, sent before that revision was drafted; one sent while it was being drafted stays open. The first
-- Blueprint (revision 1) answers none. Additive and re-runnable: one trigger function, one trigger, no change to existing rows.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
create or replace function spry_private.close_revision_requests() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.revision>1 then
  update public.spry_portal_requests q set status='resolved'
  where q.client_id=new.client_id and q.subject='Free revision request' and q.status in ('open','in_progress')
   and q.created_at<(select r.created_at from public.spry_blueprint_revisions r where r.client_id=new.client_id and r.revision=new.revision);
 end if;
 return new;
end $$;
revoke all on function spry_private.close_revision_requests() from public;
drop trigger if exists spry_close_revision_requests on public.spry_blueprint_publication_history;
create trigger spry_close_revision_requests after insert on public.spry_blueprint_publication_history for each row execute function spry_private.close_revision_requests();
insert into public.spry_schema_version(migration) values('revision-requests-close') on conflict do nothing;
commit;
