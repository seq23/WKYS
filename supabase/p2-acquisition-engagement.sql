-- Apply after p2-acquisition-lifecycle.sql. Pause/drain workers. Existing contact events are retained.
-- Explicit submitted sample follow-up requests replace the attribution-only proxy.
begin;
create or replace view public.spry_p2_acquisition_eligible with (security_invoker=true) as
with base as (
 select c.id,c.client_id,c.stage,w.service_tier,p.confirmed_at,s.started_at,
  (select min(e.created_at) from public.spry_contact_events e where e.contact_id=c.id and e.kind='profile' and e.payload->>'marketing'='true' and e.payload->'diagnostic'->>'tool' in ('ai-readiness-assessment','ai-roi-calculator','ai-time-savings-audit','build-your-ai-team','ai-ecosystem-builder','industry-ai-opportunity-audit','discover')) diagnostic_at,
  (select min(e.created_at) from public.spry_contact_events e where e.contact_id=c.id and e.kind='profile' and e.payload->>'marketing'='true' and e.payload->'sample_engagement'->>'kind'='requested_preview_followup' and e.payload->'sample_engagement'->>'case' in ('overview','solo-consultant','personal-planning','multi-startup-operator','combined-executive')) sample_at,
  (select min(o.created_at) from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='pending' and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null and o.provider_canceled_at is null and not exists(select 1 from public.spry_payment_exceptions x where x.order_id=o.id)) checkout_at,
  not exists(select 1 from public.spry_orders o where o.contact_id=c.id and (o.status in ('paid','comped','refunded','canceled') or o.paid_at is not null)) prospect,
  (select max(j.updated_at) from public.spry_lifecycle_jobs j join public.spry_lifecycle_delivery_receipts d on d.id=j.id where j.contact_id=c.id and j.kind='blueprint_ready' and d.delivery_status='delivered') delivered_at,
  exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid' and left(o.stripe_session,8)='cs_live_' and o.paid_at is not null) buyer,
  exists(select 1 from public.spry_assessments a join public.spry_assessment_publications pub on pub.client_id=a.client_id join public.spry_blueprint_current cur on cur.client_id=a.client_id join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision) join public.spry_blueprint_approvals ap on (ap.client_id,ap.revision)=(r.client_id,r.revision) where a.client_id=c.client_id and a.status='published' and a.proposal_approved and r.state='published' and ap.mechanism='OWNER' and ap.actor is not null and pub.report_sha256=r.report_sha256 and length(btrim(pub.proposal))>0 and pub.proposal=r.proposal and exists(select 1 from public.spry_blueprint_scope_attestations att where (att.client_id,att.proposal_revision)=(r.client_id,r.revision) and att.authorization_verified and att.dependencies_resolved and att.bounded and not att.unsafe and not att.unsupported and not att.self_service)) approved_proposal
 from public.spry_contacts c join public.spry_marketing_preferences p on p.contact_id=c.id cross join public.spry_launch_settings s left join public.spry_clients w on w.id=c.client_id
 where s.id and p.confirmed_at is not null and p.unsubscribed_at is null and p.suppressed_at is null and p.unsubscribe_token is not null and not c.service_email_opt_out and c.stage not in ('closed','graduated','implementation') and w.service_tier is distinct from 'suspended'
 and not exists(select 1 from public.spry_payment_holds h where h.client_id=c.client_id and h.state in ('active','manual'))
 and not exists(select 1 from public.spry_blueprint_holds h where h.client_id=c.client_id)
), candidates as (
 select b.id contact_id,v.kind,greatest(v.event_at,b.confirmed_at)+v.delay due_at,b.started_at from base b cross join lateral (values
 ('p2_diagnostic',case when b.prospect then b.diagnostic_at end,interval '1 day'),
 ('p2_sample',case when b.prospect then b.sample_at end,interval '3 days'),
 ('p2_checkout',case when b.prospect then b.checkout_at end,interval '24 hours'),
 ('p2_upgrade',case when b.buyer and b.service_tier='assessment' and b.approved_proposal and not exists(select 1 from public.spry_orders o where o.contact_id=b.id and o.kind='implementation') then b.delivered_at end,interval '5 days')
 ) v(kind,event_at,delay) where v.event_at is not null and v.event_at>=b.started_at
)
select c.contact_id,c.kind,c.contact_id::text||':'||c.kind||':once' as dedupe_key,c.due_at from candidates c join public.spry_campaign_templates t on t.kind=c.kind and t.marketing and t.enabled where c.due_at<=now() and c.due_at>now()-interval '14 days';

-- Do not send a readiness-profile transactional email for a sample-only request.
-- A genuine pre-existing diagnostic/readiness profile remains eligible normally.
do $$ declare prior text;begin
 prior:=regexp_replace(pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,true),';[[:space:]]*$','');
 if prior is null then raise exception 'Existing lifecycle eligibility view required';end if;
 execute 'create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as select e.* from ('||prior||') e where e.kind<>''profile_results'' or exists(select 1 from public.spry_contact_events c where c.contact_id=e.contact_id and c.kind=''profile'' and not (c.payload ? ''sample_engagement''))';
end $$;
-- Private aggregate counts of submitted requests, not visitors, page views or causal conversion.
create function public.spry_p2_engagement_summary() returns jsonb language sql stable security invoker set search_path='' as $$
 with e as (select e.contact_id,e.payload,p.confirmed_at is not null and p.unsubscribed_at is null and p.suppressed_at is null as active_consent from public.spry_contact_events e left join public.spry_marketing_preferences p on p.contact_id=e.contact_id where e.kind='profile' and e.created_at>=now()-interval '30 days' and e.payload->>'marketing'='true'),
 samples as (select payload->'sample_engagement'->>'case' as sample_case,count(*) as requests,count(distinct contact_id) filter(where active_consent) as confirmed_contacts from e where payload->'sample_engagement'->>'kind'='requested_preview_followup' and payload->'sample_engagement'->>'case' in ('overview','solo-consultant','personal-planning','multi-startup-operator','combined-executive') group by 1),
 segments as (select payload->'acquisition_context'->>'scope' as scope,payload->'acquisition_context'->>'buyer' as buyer,count(*) as submissions,count(distinct contact_id) filter(where active_consent) as confirmed_contacts from e where payload->'acquisition_context'->>'scope' in ('personal','business','multi_venture','department','division','initiative','portfolio_company','combined') and payload->'acquisition_context'->>'buyer' in ('individual','solo','multi_venture','combined','owner','division','functional','ai_leader','technology','pe','champion','unknown') group by 1,2)
 select jsonb_build_object('window_days',30,'samples',coalesce((select jsonb_agg(to_jsonb(s) order by s.sample_case) from samples s),'[]'::jsonb),'segments',coalesce((select jsonb_agg(to_jsonb(s) order by s.scope,s.buyer) from segments s),'[]'::jsonb));
$$;
revoke all on function public.spry_p2_engagement_summary() from public,anon,authenticated;
grant execute on function public.spry_p2_engagement_summary() to service_role;
commit;
