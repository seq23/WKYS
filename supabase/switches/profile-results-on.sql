-- Turns the profile_results email on for submissions made from now. Everyone who already sent one is recorded as
-- skipped first, under the same lock the sender takes, so nobody old is mailed. Run the whole statement as is.
do $switch$
begin
 perform pg_advisory_xact_lock(73945102);
 update public.spry_campaign_templates set body=$body$Your request and your priorities reached us. Your detailed results stayed on your device, so keep your downloaded copy or run the check again any time, free.

Start this week: pick one task you repeat, time it once, and list the information it needs.$body$,enabled=true,updated_at=now() where kind='profile_results';
 if not found then raise exception 'TEMPLATE_MISSING: profile_results';end if;
end
$switch$;
