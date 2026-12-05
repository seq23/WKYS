-- P3: private, observed operational metrics and immutable daily owner digest.
-- Additive only; no payments, email, provider or publication mutations.
begin;
create table public.spry_p3_daily_digest (
 day date primary key, recorded_at timestamptz not null default clock_timestamp(),
 metrics jsonb not null check(jsonb_typeof(metrics)='object' and octet_length(metrics::text)<=50000)
);
alter table public.spry_p3_daily_digest enable row level security;
revoke all on public.spry_p3_daily_digest from public,anon,authenticated,service_role;
grant select,insert on public.spry_p3_daily_digest to service_role;

create function public.spry_p3_conversion_summary() returns jsonb
language sql stable security invoker set search_path='' as $$
with cohort as (
 select o.id,o.contact_id,o.created_at,o.paid_at,o.status,o.stripe_session,c.client_id
 from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id
 where o.kind='assessment' and o.created_at>=now()-interval '30 days'
 and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null
), paid as (
 select * from cohort where status='paid' and paid_at is not null
), progression as (
 select p.*,a.status as intake_status,pub.published_at,
 exists(select 1 from public.spry_lifecycle_delivery_receipts d where d.contact_id=p.contact_id and d.kind='blueprint_ready' and d.delivery_status='delivered' and d.updated_at>=p.paid_at) as notified,
 exists(select 1 from public.spry_orders u where u.contact_id=p.contact_id and u.kind='implementation' and u.status='paid' and u.paid_at>=p.paid_at and left(u.stripe_session,8)='cs_live_') as upgrade_paid
 from paid p left join public.spry_assessments a on a.client_id=p.client_id
 left join public.spry_assessment_publications pub on pub.client_id=p.client_id and pub.published_at>=p.paid_at
), funnel as (
 select (select count(*) from cohort) as checkout_orders,
 count(*) as paid_orders,
 count(*) filter(where intake_status in ('submitted','review','published')) as intake_submitted,
 count(*) filter(where published_at is not null) as published,
 count(*) filter(where published_at is not null and notified) as verified_delivery,
 count(*) filter(where upgrade_paid) as paid_upgrade,
 count(*) filter(where published_at is not null) as fulfillment_sample,
 round((percentile_cont(0.5) within group(order by extract(epoch from (published_at-paid_at))/3600) filter(where published_at is not null))::numeric,2) as median_publication_hours,
 round((percentile_cont(0.95) within group(order by extract(epoch from (published_at-paid_at))/3600) filter(where published_at is not null))::numeric,2) as p95_publication_hours
 from progression
), revenue as (
 select count(*) filter(where kind='assessment') as blueprint_paid_orders,
 count(*) filter(where kind='implementation') as implementation_paid_orders,
 coalesce(sum(amount) filter(where kind='assessment'),0) as blueprint_gross_cents,
 coalesce(sum(amount) filter(where kind='implementation'),0) as implementation_gross_cents
 from public.spry_orders where status='paid' and paid_at>=now()-interval '7 days'
 and left(stripe_session,8)='cs_live_' and blueprint_test_promotion_id is null
), usage as (
 select count(*) as reservations,coalesce(sum(reserved_microusd),0) as reserved_microusd,
 sum(reported_microusd) filter(where reported_microusd is not null) as reported_microusd,
 count(*) filter(where receipt_state in ('legacy','reserved','uncertain','overrun') or reported_microusd is null) as incomplete_receipts,
 count(*) filter(where receipt_state='overrun') as overruns
 from public.spry_ai_reservations where created_at>=now()-interval '24 hours'
), queues as (
 select
 (select count(*) from public.spry_payment_exceptions where state='open') as payment_exceptions,
 (select count(*) from public.spry_payment_holds where state in ('active','manual')) as payment_holds,
 (select count(*) from public.spry_assessment_exceptions where state in ('open','reviewed')) as assessment_exceptions,
 (select count(*) from public.spry_blueprint_holds) as editorial_holds,
 (select count(*) from public.spry_blueprint_current c join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(c.client_id,c.revision) where r.state='ready_for_founder_review') as human_approvals,
 (select count(*) from public.spry_service_delivery_overview where needs_review) as service_delivery_exceptions,
 (select count(*) from public.spry_lifecycle_delivery_receipts d join public.spry_campaign_templates t on t.kind=d.kind where t.marketing and d.needs_review) as marketing_delivery_exceptions,
 (select count(*) from public.spry_automation_jobs where state='failed') as failed_jobs,
 (select count(*) from public.spry_automation_jobs where state='running' and lease_until<now()) as expired_job_leases,
 (select count(*) from public.spry_confirmation_jobs where state='failed') as failed_confirmations,
 (select count(*) from public.spry_sheet_backup where state='failed') as failed_backups,
 (select count(*) from public.spry_cal_bookings where state='confirmed' and starts_at>=now() and starts_at<now()+interval '7 days') as upcoming_bookings
)
select jsonb_build_object('version',1,'as_of',now(),
 'cohort',to_jsonb(funnel)||jsonb_build_object('window_days',30,'basis','live non-complimentary checkout orders created in window; current paid status; observed milestones, not visitor conversion'),
 'revenue',to_jsonb(revenue)||jsonb_build_object('window_days',7,'basis','currently paid live orders by paid_at; gross, not net cash or profit',
 'refunded_orders_paid_in_window',(select count(*) from public.spry_orders where status='refunded' and paid_at>=now()-interval '7 days' and left(stripe_session,8)='cs_live_'),
 'complimentary_orders_created_in_window',(select count(*) from public.spry_orders where status='comped' and created_at>=now()-interval '7 days'),
 'sandbox_orders_created_in_window',(select count(*) from public.spry_orders where left(stripe_session,8)='cs_test_' and created_at>=now()-interval '7 days')),
 'acquisition',jsonb_build_object('window_days',30,'diagnostic_contacts',(select count(distinct contact_id) from public.spry_contact_events where created_at>=now()-interval '30 days' and kind='profile' and payload->'diagnostic'->>'tool' is not null),'sample_request_contacts',(select count(distinct contact_id) from public.spry_contact_events where created_at>=now()-interval '30 days' and kind='profile' and payload->'sample_engagement'->>'kind'='requested_preview_followup'),'new_contacts_7d',(select count(*) from public.spry_contacts where created_at>=now()-interval '7 days')),
 'ai',to_jsonb(usage)||jsonb_build_object('window_hours',24,'daily_budget_microusd',(select daily_microusd from public.spry_ai_budget where id),'paused',(select paused from public.spry_ai_operations where id)),
 'queues',to_jsonb(queues),
 'workload',public.spry_concierge_workload_summary(),
 'unknown',jsonb_build_object('qualified_visits',null,'visitor_conversion_rate',null,'net_revenue_cents',null,'actual_contribution_margin',null,'acquisition_cost_per_customer',null,'intervention_free_rate',null,'customer_satisfaction',null,'refund_event_rate',null))
from funnel,revenue,usage,queues;
$$;

-- One immutable first-observed digest per UTC day. Repeated scheduler calls are cheap.
-- Honor the existing automation pause; a disabled digest never touches customer jobs.
create function public.spry_p3_save_digest() returns boolean
language plpgsql security invoker set search_path='' as $$
declare d date:=(now() at time zone 'UTC')::date;
begin
 if not exists(select 1 from public.spry_automation_settings where id and not paused) then return false;end if;
 if exists(select 1 from public.spry_p3_daily_digest where day=d) then return false;end if;
 perform pg_advisory_xact_lock(73945193);
 if exists(select 1 from public.spry_p3_daily_digest where day=d) then return false;end if;
 insert into public.spry_p3_daily_digest(day,metrics) values(d,public.spry_p3_conversion_summary()) on conflict do nothing;
 return found;
end $$;
revoke all on function public.spry_p3_conversion_summary(),public.spry_p3_save_digest() from public,anon,authenticated;
grant execute on function public.spry_p3_conversion_summary(),public.spry_p3_save_digest() to service_role;
commit;
