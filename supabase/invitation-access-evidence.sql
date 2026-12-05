begin;
-- Account access is evidence of successful activation, not mail delivery.
create view public.spry_invitation_access_evidence with (security_invoker=false) as
select c.id as contact_id, max(u.last_sign_in_at) as verified_access_at
from public.spry_contacts c
join public.spry_memberships m on m.client_id=c.client_id
join auth.users u on u.id=m.user_id and lower(u.email)=lower(c.email)
join public.spry_clients cl on cl.id=c.client_id
where u.email_confirmed_at is not null and u.last_sign_in_at is not null
and c.stage<>'closed' and cl.service_tier<>'suspended'
and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid')
group by c.id;
revoke all on public.spry_invitation_access_evidence from public,anon,authenticated;
grant select on public.spry_invitation_access_evidence to service_role;
create or replace function public.spry_next_paid_invitation()
returns jsonb language sql security invoker set search_path='' as $$
 select to_jsonb(c) from public.spry_contacts c
 join public.spry_clients cl on cl.id=c.client_id
 where c.invite_status='not_sent' and c.stage<>'closed'
 and cl.service_tier<>'suspended'
 and not exists(select 1 from public.spry_invitation_access_evidence e where e.contact_id=c.id)
 and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid')
 order by c.created_at,c.id limit 1
$$;
create or replace view public.spry_service_delivery_overview with (security_invoker=true) as
select 'lifecycle'::text as source,j.id::text as record_id,j.contact_id,j.kind,
 j.state::text as state,j.delivery_status,j.updated_at,j.last_event_at,j.needs_review
 from public.spry_lifecycle_delivery_receipts j
 join public.spry_campaign_templates t on t.kind=j.kind where not t.marketing
union all
select 'invitation',c.id::text,c.id,'account_invitation',c.invite_status::text,
 case when e.contact_id is not null then 'account_access_verified_not_email_receipt' when c.invite_status='sent' then 'auth_provider_accepted_unverified_delivery'
 when c.invite_status='needs_review' then 'uncertain'
 when c.invite_status='sending' then 'in_progress'
 else 'pending' end,c.invite_updated_at,e.verified_access_at,
 (e.contact_id is null and (c.invite_status='needs_review' or (c.invite_status='sending' and c.invite_updated_at<now()-interval '5 minutes')))
 from public.spry_contacts c left join public.spry_invitation_access_evidence e on e.contact_id=c.id
 where exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid')
union all
select 'publication',c.id::text,c.id,'blueprint_publication','published',
 'published_in_portal_not_email_receipt',p.published_at,null::timestamptz,false
 from public.spry_assessment_publications p join public.spry_contacts c on c.client_id=p.client_id
 where exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid');
commit;
