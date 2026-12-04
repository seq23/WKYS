-- Additive, service-role only. Provider events are recorded by the existing signed webhook.
begin;
create index if not exists spry_email_events_provider_type on public.spry_email_events(provider_id,event_type);
create view public.spry_lifecycle_delivery_receipts with (security_invoker=true) as
select j.id,j.contact_id,j.kind,j.state,j.attempts,j.provider_id,j.error_code,j.updated_at,
 case
  when e.complained then 'complained'
  when e.bounced then 'bounced'
  when e.delivered then 'delivered'
  when e.sent then 'provider_sent'
  when j.provider_id is not null then 'provider_accepted'
  when j.state='failed' and p.job_id is not null then 'uncertain'
  when j.state='failed' then 'failed_before_payload'
  when j.state='skipped' then 'skipped'
  else 'pending'
 end as delivery_status,
 e.last_event_at,
 (coalesce(e.complained,false) or coalesce(e.bounced,false) or j.state='failed'
  or (j.state='done' and not coalesce(e.delivered,false) and j.updated_at<now()-interval '24 hours')) as needs_review
from public.spry_lifecycle_jobs j
left join public.spry_lifecycle_payloads p on p.job_id=j.id
left join lateral (
 select bool_or(event_type='email.complained') complained,
 bool_or(event_type='email.bounced') bounced,
 bool_or(event_type='email.delivered') delivered,
 bool_or(event_type='email.sent') sent,max(created_at) last_event_at
 from public.spry_email_events where provider_id=j.provider_id
) e on true;
revoke all on public.spry_lifecycle_delivery_receipts from public,anon,authenticated;
grant select on public.spry_lifecycle_delivery_receipts to service_role;
create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as
with base as (select c.*,a.status as assessment_status,a.proposal_approved,a.updated_at as assessment_updated,a.revision,w.service_tier,p.confirmed_at,p.unsubscribed_at,p.suppressed_at, s.started_at,
 (select min(created_at) from public.spry_contact_events e where e.contact_id=c.id and e.kind='inquiry' and not (e.payload ? 'original_received_at')) inquiry_at,
 (select min(created_at) from public.spry_contact_events e where e.contact_id=c.id and e.kind='profile') profile_at,
 (select min(paid_at) from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid') assessment_paid,
 (select min(paid_at) from public.spry_orders o where o.contact_id=c.id and o.kind='implementation' and o.status='paid') implementation_paid,
 (select min(created_at) from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='pending' and o.stripe_session is not null) checkout_at,
 (select published_at from public.spry_assessment_publications x where x.client_id=c.client_id) published_at
 from public.spry_contacts c left join public.spry_assessments a on a.client_id=c.client_id left join public.spry_clients w on w.id=c.client_id left join public.spry_marketing_preferences p on p.contact_id=c.id cross join public.spry_launch_settings s where s.id and c.stage<>'closed' and not c.service_email_opt_out and p.suppressed_at is null),
 candidates as (select b.id contact_id,v.kind,v.key,v.due_at,b.started_at,b.confirmed_at,b.unsubscribed_at from base b cross join lateral (values
 ('inquiry_ack','once',case when b.assessment_paid is null then b.inquiry_at end),
 ('profile_results','once',case when b.assessment_paid is null then b.profile_at end),
 ('checkout_recovery','once',case when b.assessment_paid is null and b.checkout_at>now()-interval '24 hours' then b.checkout_at+interval '2 hours' end),
 ('assessment_welcome','once',case when b.service_tier='assessment' and b.invite_status='sent' and b.assessment_status='intake' then b.assessment_paid end),
 ('intake_received','once',case when b.assessment_paid is not null and b.service_tier='assessment' and b.assessment_status in ('submitted','review') then b.assessment_updated end),
 ('consultation','once',case when b.assessment_paid is not null and b.service_tier='assessment' and b.assessment_status='published' then b.published_at+interval '2 days' end),
 ('implementation_consideration','once',case when b.assessment_paid is not null and b.implementation_paid is null and b.service_tier='assessment' and b.assessment_status='published' and not b.proposal_approved then b.published_at+interval '5 days' end),
 ('proposal_followup_1',coalesce(b.revision::text,'0'),case when b.assessment_paid is not null and b.implementation_paid is null and b.service_tier='assessment' and b.assessment_status='published' and b.proposal_approved then b.published_at+interval '3 days' end),
 ('proposal_followup_2',coalesce(b.revision::text,'0'),case when b.assessment_paid is not null and b.implementation_paid is null and b.service_tier='assessment' and b.assessment_status='published' and b.proposal_approved then b.published_at+interval '10 days' end),
 ('implementation_welcome','once',case when b.service_tier='implementation' and b.stage<>'graduated' then b.implementation_paid end),
 ('graduation','once',case when b.service_tier='implementation' and b.implementation_paid is not null and b.stage='graduated' then b.updated_at end),
 ('referral','once',case when b.service_tier='implementation' and b.implementation_paid is not null and b.stage='graduated' then b.updated_at+interval '7 days' end),
 ('long_term','once',case when b.assessment_paid is null and b.stage in ('new_inquiry','profile_completed','assessment_offered') then b.confirmed_at+interval '60 days' end)
 ) v(kind,key,due_at) union all select b.id,'milestone_complete',m.id::text,m.occurred_at,b.started_at,b.confirmed_at,b.unsubscribed_at from base b join public.spry_milestone_events m on m.client_id=b.client_id where b.service_tier='implementation' and b.implementation_paid is not null)
 select c.contact_id,c.kind,c.contact_id::text||':'||c.kind||':'||c.key as dedupe_key,c.due_at from candidates c join public.spry_campaign_templates t on t.kind=c.kind where c.due_at>=c.started_at and c.due_at<=now() and (not t.marketing or c.due_at>now()-interval '30 days') and t.enabled and (not t.marketing or (c.confirmed_at is not null and c.unsubscribed_at is null));
commit;
