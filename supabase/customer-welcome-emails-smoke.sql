-- Rollback-only PostgreSQL regression for customer-welcome-emails.sql. No email is sent.
-- Proves both paying-customer welcomes are on, transactional (no marketing consent needed), in the new wording,
-- and still only eligible after payment (an unpaid contact is never eligible).
begin;
do $$ begin
 if (select count(*) from public.spry_campaign_templates where kind in ('assessment_welcome','implementation_welcome') and enabled and not marketing)<>2 then raise exception 'welcome templates not on'; end if;
 if exists(select 1 from public.spry_campaign_templates where kind in ('assessment_welcome','implementation_welcome') and (subject not like 'Payment received:%' or body like '%SPRY assessment%' or body not like '%What happens next%')) then raise exception 'welcome wording not applied'; end if;
 if exists(select 1 from public.spry_lifecycle_eligible e join public.spry_contacts c on c.id=e.contact_id where e.kind in ('assessment_welcome','implementation_welcome') and not exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.status='paid')) then raise exception 'unpaid contact eligible for a welcome'; end if;
end $$;
rollback;
