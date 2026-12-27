-- Turns the inquiry_ack email off again. The skipped rows stay, so turning it back on cannot mail them.
update public.spry_campaign_templates set enabled=false,updated_at=now() where kind='inquiry_ack';
