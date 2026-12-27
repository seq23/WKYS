-- Run before SPRY_ACQUISITION_ENGAGEMENT_ENABLED is set: the follow-up email described sections and a worksheet
-- the preview pages do not have. Changes words only; who is mailed is decided by the variable. Safe to run twice.
do $switch$
begin
 update public.spry_campaign_templates set body=$body$Look through the short fictional previews of the Blueprint and the Workbook, section by section.

Then write down the one result you want from your own first 30 days, and the number that would show it. That is what to measure any plan against.$body$,updated_at=now() where kind='p2_sample';
 if not found then raise exception 'TEMPLATE_MISSING: p2_sample';end if;
end
$switch$;
