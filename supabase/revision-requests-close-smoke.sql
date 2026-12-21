-- Rollback-only regression for revision-requests-close.sql. Reads definitions only.
begin;
do $$
declare d text;
begin
 if not exists(select 1 from pg_trigger where tgrelid='public.spry_blueprint_publication_history'::regclass and tgname='spry_close_revision_requests' and tgenabled='O') then raise exception 'the request-closing trigger is missing';end if;
 select pg_get_functiondef('spry_private.close_revision_requests'::regproc) into d;
 if position('new.revision>1' in d)=0 or position('q.created_at<(select r.created_at' in d)=0 then raise exception 'a request the revision did not answer would be closed';end if;
end $$;
rollback;
