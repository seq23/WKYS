begin;
create view public.spry_service_delivery_overview with (security_invoker=true) as
select 'lifecycle'::text as source,j.id::text as record_id,j.contact_id,j.kind,
 j.state::text as state,j.delivery_status,j.updated_at,j.last_event_at,j.needs_review
 from public.spry_lifecycle_delivery_receipts j
 join public.spry_campaign_templates t on t.kind=j.kind where not t.marketing
union all
select 'invitation',c.id::text,c.id,'account_invitation',c.invite_status::text,
 case when c.invite_status='sent' then 'auth_provider_accepted_unverified_delivery'
 when c.invite_status='needs_review' then 'uncertain'
 when c.invite_status='sending' then 'in_progress'
 else 'pending' end,c.invite_updated_at,null::timestamptz,
 (c.invite_status='needs_review' or (c.invite_status='sending' and c.invite_updated_at<now()-interval '5 minutes'))
 from public.spry_contacts c
 where exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid')
union all
select 'publication',c.id::text,c.id,'blueprint_publication','published',
 'published_in_portal_not_email_receipt',p.published_at,null::timestamptz,false
 from public.spry_assessment_publications p join public.spry_contacts c on c.client_id=p.client_id
 where exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid');
revoke all on public.spry_service_delivery_overview from public,anon,authenticated;
grant select on public.spry_service_delivery_overview to service_role;
commit;
