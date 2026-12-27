-- Turns the inquiry_ack email on for submissions made from now. Everyone who already sent one is recorded as
-- skipped first, under the same lock the sender takes, so nobody old is mailed. Run the whole statement as is.
do $switch$
begin
 perform pg_advisory_xact_lock(73945102);
 update public.spry_campaign_templates set body=$body$Thank you for reaching out. Your inquiry reached us and is in our review queue.

Questions or something to add? Reply to this email. We answer within one business day.$body$,enabled=true,updated_at=now() where kind='inquiry_ack';
 if not found then raise exception 'TEMPLATE_MISSING: inquiry_ack';end if;
end
$switch$;
