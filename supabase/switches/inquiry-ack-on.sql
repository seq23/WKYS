-- Turns the inquiry_ack email on for submissions made from now. Everyone who already sent one is recorded as
-- skipped first, under the same lock the sender takes, so nobody old is mailed. Run the whole statement as is.
do $switch$
begin
 perform pg_advisory_xact_lock(73945102);
 insert into public.spry_lifecycle_jobs(contact_id,kind,dedupe_key,due_at,state,error_code)
  select contact_id,'inquiry_ack',contact_id::text||':inquiry_ack:once',coalesce(min(created_at),now()),'skipped','BEFORE_TURN_ON'
  from public.spry_contact_events where kind='inquiry' group by contact_id
  on conflict(dedupe_key) do nothing;
 update public.spry_campaign_templates set body=$body$Thank you for reaching out. Your inquiry reached us and is in our review queue.

Questions or something to add? Reply to this email. We answer within one business day.$body$,enabled=true,updated_at=now() where kind='inquiry_ack';
 if not found then raise exception 'TEMPLATE_MISSING: inquiry_ack';end if;
end
$switch$;
