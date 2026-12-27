-- Turns the profile_results email on for submissions made from now. Everyone who already sent one is recorded as
-- skipped first, under the same lock the sender takes, so nobody old is mailed. Run the whole statement as is.
do $switch$
begin
 perform pg_advisory_xact_lock(73945102);
 insert into public.spry_lifecycle_jobs(contact_id,kind,dedupe_key,due_at,state,error_code)
  select contact_id,'profile_results',contact_id::text||':profile_results:once',coalesce(min(created_at),now()),'skipped','BEFORE_TURN_ON'
  from public.spry_contact_events where kind='profile' group by contact_id
  on conflict(dedupe_key) do nothing;
 update public.spry_campaign_templates set body=$body$Your request and your priorities reached us. Your detailed results stayed on your device, so keep your downloaded copy or run the check again any time, free.

Start this week: pick one task you repeat, time it once, and list the information it needs.$body$,enabled=true,updated_at=now() where kind='profile_results';
 if not found then raise exception 'TEMPLATE_MISSING: profile_results';end if;
end
$switch$;
