-- Rollback-only regression for the nine switches. Emails (supabase/switches): turning one on mails nobody who submitted
-- before it, and does mail the first person who submits after it. No provider calls.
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
-- Sale attribution: an order carries the profile event of its own contact, never another contact's.
do $$ declare c uuid; e uuid:=gen_random_uuid(); s jsonb; begin
 c:=public.spry_capture(e,'attr-'||gen_random_uuid()||'@example.invalid','TEST Attr','','profile','{"attribution":{"landing":"/turn-on-test","utm_source":"turnontest"}}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount,acquisition_event_id) values(c,'assessment',150000,e);
 s:=public.spry_acquisition_summary();
 if not exists(select 1 from jsonb_array_elements(s->'rows') r where r->>'landing'='/turn-on-test' and r->>'source'='turnontest') then raise exception 'sale not attributed: %',s;end if;
 begin
  insert into public.spry_orders(contact_id,kind,amount,acquisition_event_id) select contact,'assessment',150000,e from switch_people where who='old_profile';
  raise exception 'another contact''s event accepted';
 exception when others then if sqlerrm not like '%contact mismatch%' then raise;end if;
 end;
end $$;
-- Sample follow-up (switch 8): the turn-on SQL replaces the words that promised 19 sections and a worksheet.
update public.spry_campaign_templates set body='Explore the short fictional previews of the 19 Blueprint sections and the separate bring-your-own-AI implementation handoff. Use the worksheet to define what success means for your own scope.' where kind='p2_sample';
\ir switches/sample-followup-on.sql
do $$ declare b text; begin
 select body into b from public.spry_campaign_templates where kind='p2_sample';
 if b ~* '19 |worksheet|handoff' or b !~ 'Workbook' then raise exception 'sample follow-up still promises what the previews do not show: %',b;end if;
end $$;
rollback;
