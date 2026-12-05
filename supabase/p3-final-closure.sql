-- Final lean P3: cohort economics and one bounded operational escalation per UTC day.
-- Existing tables, service-only RPCs and notification queue; no new role or money movement.
begin;
create function public.spry_p3_closeout_summary() returns jsonb
language sql stable security invoker set search_path='' as $$
with paid as (
 select o.id, f.collected_cents, f.refunded_cents, (f.order_id is not null and f.currency='usd' and f.collected_cents>0 and f.refunded_cents between 0 and f.collected_cents and f.observed_at between now()-interval '1 day' and now() and o.payment_event_version=o.payment_reconciled_version and f.dispute_state in ('none','won')) as covered
 from public.spry_orders o left join public.spry_financial_observations f on f.order_id=o.id and f.intent_id=o.stripe_payment_intent
 where o.paid_at between now()-interval '30 days' and now() and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null and o.status in ('paid','refunded')
), cohort as (select count(*) as orders,count(*) filter(where covered) as covered,sum(collected_cents) filter(where covered) as captured,sum(refunded_cents) filter(where covered) as refunded from paid),
month as (select month,blueprint_settled_cents+implementation_settled_cents as settled,blueprint_settled_cents+implementation_settled_cents-blueprint_delivery_cents-implementation_delivery_cents-acquisition_cents as contribution from public.spry_p3_monthly_evidence order by month desc,recorded_at desc,id desc limit 1),
work as (select m.month,m.settled,m.contribution,count(w.id) as receipts,sum(w.minutes) as minutes from month m left join public.spry_concierge_workload w on w.occurred_on>=m.month and w.occurred_on<m.month+interval '1 month' group by m.month,m.settled,m.contribution),
urgent as (select count(*) as count from public.spry_p3_routable where kind<>'strategy_consultation' and (kind in ('payment_exception','payment_hold') or due_at<=now()-interval '24 hours'))
select jsonb_build_object('version',1,'refund_cohort',jsonb_build_object('orders',orders,'covered',covered,'captured_cents',case when orders>0 and covered=orders then captured end,'refunded_cents',case when orders>0 and covered=orders then refunded end,'refund_pct',case when orders>0 and covered=orders then round(100.0*refunded/nullif(captured,0),2) end),'time_month',(select to_jsonb(w) from work w),'escalations',(select count from urgent)) from cohort;
$$;
create function public.spry_p3_enqueue_escalation() returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.spry_automation_settings where id and not paused and email_enabled) or not exists(select 1 from public.spry_wl_notify_settings where id and enabled and cardinality(recipients)>0 and ('p3_operational_escalation'=any(categories) or '*'=any(categories))) or not exists(select 1 from public.spry_p3_routable where kind<>'strategy_consultation' and (kind in ('payment_exception','payment_hold') or due_at<=now()-interval '24 hours')) then return false;end if;
 insert into public.spry_wl_notifications(event_key,category) values('p3-operational-escalation:'||(now() at time zone 'UTC')::date::text,'p3_operational_escalation') on conflict(event_key) do nothing;return found;
end $$;
create or replace function public.spry_claim_assessment_notice() returns setof public.spry_wl_notifications
 language plpgsql security invoker set search_path='' as $$begin
 update public.spry_wl_notifications set state='failed' where category in ('assessment_exception','service_delivery_exception','p3_operational_escalation') and state='running' and next_at<=now() and attempts>=5;
 if not exists(select 1 from public.spry_wl_notify_settings where id and enabled and cardinality(recipients)>0) then return;end if;
 return query update public.spry_wl_notifications n set state='running',attempts=n.attempts+1,lease=gen_random_uuid(),next_at=now()+interval '10 minutes' where n.id=(select q.id from public.spry_wl_notifications q where q.category in ('assessment_exception','service_delivery_exception','p3_operational_escalation') and q.state in ('queued','running') and q.next_at<=now() and q.attempts<5 order by q.created_at for update skip locked limit 1) returning n.*;
end $$;
revoke all on function public.spry_p3_closeout_summary(),public.spry_p3_enqueue_escalation() from public,anon,authenticated;
grant execute on function public.spry_p3_closeout_summary(),public.spry_p3_enqueue_escalation() to service_role;
commit;
