-- Turns the profile_results email off again. The skipped rows stay, so turning it back on cannot mail them.
update public.spry_campaign_templates set enabled=false,updated_at=now() where kind='profile_results';
