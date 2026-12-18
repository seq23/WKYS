-- Rollback-only PostgreSQL regression for directory-reader.sql (disposable CI database only, never production).
-- A directory reader is saved as its own kind and stage, gets no inquiry acknowledgement, queues a founder notice the
-- lane claims, moves up when they later inquire, and an existing inquiry is never moved down to reader.
begin;
do $$ declare r uuid; q uuid; s text; begin
 r:=public.spry_capture(gen_random_uuid(),'dir-reader-smoke@example.test','Directory reader','','directory_reader','{"one_pager":"missed-call-text-back"}'::jsonb);
 select stage into s from public.spry_contacts where id=r; if s<>'directory_reader' then raise exception 'reader stage is %',s; end if;
 if exists(select 1 from public.spry_lifecycle_eligible where contact_id=r and kind in ('inquiry_ack','long_term')) then raise exception 'a reader is eligible for an inquiry email'; end if;
 if exists(select 1 from public.spry_sheet_backup b join public.spry_contact_events e on e.id=b.event_id where e.contact_id=r) then raise exception 'a reader was queued for the inquiry sheet'; end if;
 if not exists(select 1 from public.spry_wl_notifications where category='directory_reader' and target in (select id from public.spry_contact_events where contact_id=r)) then raise exception 'no founder notice queued for the reader'; end if;
 if position('''directory_reader''' in pg_get_functiondef('public.spry_claim_assessment_notice()'::regprocedure))=0 then raise exception 'the founder lane does not claim reader notices'; end if;
 perform public.spry_capture(gen_random_uuid(),'dir-reader-smoke@example.test','Pat Reader','','inquiry','{}'::jsonb);
 select stage into s from public.spry_contacts where id=r; if s<>'new_inquiry' then raise exception 'a reader who inquires stays %',s; end if;
 q:=public.spry_capture(gen_random_uuid(),'dir-inquirer-smoke@example.test','Sam Buyer','','inquiry','{}'::jsonb);
 perform public.spry_capture(gen_random_uuid(),'dir-inquirer-smoke@example.test','Directory reader','','directory_reader','{}'::jsonb);
 select stage into s from public.spry_contacts where id=q; if s<>'new_inquiry' then raise exception 'an inquiry was moved down to %',s; end if;
 begin perform public.spry_capture(gen_random_uuid(),'x@example.test','X','','newsletter','{}'::jsonb); raise exception 'unknown kind accepted'; exception when raise_exception then if sqlerrm='unknown kind accepted' then raise; end if; end;
end $$;
rollback;
