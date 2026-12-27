-- Rollback-only regression for supabase/switches: turning an email on mails nobody who submitted before it, and does
-- mail the first person who submits after it. No provider calls.
begin;
update public.spry_launch_settings set campaigns_enabled=true,started_at=now()-interval '2 days' where id;
update public.spry_automation_settings set paused=false,email_enabled=true where id;
create temp table switch_people(who text primary key,contact uuid) on commit drop;
do $$ begin
 insert into switch_people values
  ('old_inquiry',public.spry_capture(gen_random_uuid(),'old-inquiry-'||gen_random_uuid()||'@example.invalid','TEST Old','','inquiry','{}'::jsonb)),
  ('old_profile',public.spry_capture(gen_random_uuid(),'old-profile-'||gen_random_uuid()||'@example.invalid','TEST Old','','profile','{}'::jsonb));
 update public.spry_contact_events set created_at=now()-interval '1 day' where contact_id in (select contact from switch_people);
end $$;
\ir switches/inquiry-ack-on.sql
\ir switches/profile-results-on.sql
do $$ begin
 insert into switch_people values
  ('new_inquiry',public.spry_capture(gen_random_uuid(),'new-inquiry-'||gen_random_uuid()||'@example.invalid','TEST New','','inquiry','{}'::jsonb)),
  ('new_profile',public.spry_capture(gen_random_uuid(),'new-profile-'||gen_random_uuid()||'@example.invalid','TEST New','','profile','{}'::jsonb));
 perform public.spry_lifecycle_claim();
end $$;
do $$ declare bad text; begin
 select string_agg(p.who||':'||coalesce(j.state,'none'),', ') into bad
 from switch_people p
 left join public.spry_lifecycle_jobs j on j.contact_id=p.contact and j.kind=case when p.who like '%inquiry' then 'inquiry_ack' else 'profile_results' end
 where (p.who like 'old%' and j.state is distinct from 'skipped') or (p.who like 'new%' and coalesce(j.state,'none') not in ('queued','running'));
 if bad is not null then raise exception 'turn-on mailed the wrong people: %',bad;end if;
end $$;
\ir switches/inquiry-ack-off.sql
\ir switches/profile-results-off.sql
do $$ begin
 if exists(select 1 from public.spry_lifecycle_eligible where kind in ('inquiry_ack','profile_results')) then raise exception 'still eligible after undo';end if;
end $$;
rollback;
