-- Additive, read-only observed economics and broader founder routing. No provider mutation.
begin;
create table public.spry_p3_order_cost_evidence (
 id uuid primary key, order_id uuid not null references public.spry_orders(id), actor uuid not null,
 direct_cost_cents bigint not null check(direct_cost_cents between 0 and 1000000000000),
 evidence_ref text not null check(evidence_ref ~ '^[A-Za-z0-9][A-Za-z0-9._:/ -]{0,159}$'), recorded_at timestamptz not null default clock_timestamp()
);
create index on public.spry_p3_order_cost_evidence(order_id,recorded_at desc,id desc);
alter table public.spry_p3_order_cost_evidence enable row level security;
revoke all on public.spry_p3_order_cost_evidence from public,anon,authenticated,service_role;
grant select,insert on public.spry_p3_order_cost_evidence to service_role;
create function public.spry_p3_record_order_cost(p_id uuid,p_actor uuid,p_order uuid,p_cost bigint,p_ref text,p_expected uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
declare prev uuid; old public.spry_p3_order_cost_evidence;
begin
 if not exists(select 1 from public.spry_blueprint_owners o join public.spry_founders f using(user_id) where o.user_id=p_actor) then return false;end if;
 if p_cost is null or p_cost<0 or p_cost>1000000000000 or p_ref is null or p_ref !~ '^[A-Za-z0-9][A-Za-z0-9._:/ -]{0,159}$' then return false;end if;
 perform pg_advisory_xact_lock(73945234);
 select * into old from public.spry_p3_order_cost_evidence where id=p_id;
 if found then return (old.actor,old.order_id,old.direct_cost_cents,old.evidence_ref) is not distinct from (p_actor,p_order,p_cost,p_ref);end if;
 if not exists(select 1 from public.spry_orders where id=p_order and paid_at is not null and status in ('paid','refunded') and left(stripe_session,8)='cs_live_' and blueprint_test_promotion_id is null) then return false;end if;
 select id into prev from public.spry_p3_order_cost_evidence where order_id=p_order order by recorded_at desc,id desc limit 1;
 if prev is distinct from p_expected then return false;end if;
 insert into public.spry_p3_order_cost_evidence(id,order_id,actor,direct_cost_cents,evidence_ref) values(p_id,p_order,p_actor,p_cost,p_ref);return true;
end $$;
revoke all on function public.spry_p3_record_order_cost(uuid,uuid,uuid,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.spry_p3_record_order_cost(uuid,uuid,uuid,bigint,text,uuid) to service_role;
create or replace function public.spry_p3_measurement_summary() returns jsonb
language sql stable security invoker set search_path='' as $$
with paid as (
 select o.id,o.contact_id,o.kind,o.paid_at,o.payment_event_version,o.payment_reconciled_version,f.order_id,f.collected_cents,f.refunded_cents,f.fee_cents,f.dispute_state,f.observed_at
 from public.spry_orders o left join public.spry_financial_observations f on f.order_id=o.id and f.intent_id=o.stripe_payment_intent
 where o.paid_at>=now()-interval '30 days' and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null and o.status in ('paid','refunded')
), net as(select count(*) orders,count(*) filter(where order_id is not null and fee_cents is not null and dispute_state in ('none','won') and observed_at>=now()-interval '1 day' and payment_event_version=payment_reconciled_version) covered,
 sum(collected_cents-refunded_cents-fee_cents) net_cents,count(*) filter(where refunded_cents>0) refunded_orders from paid),
refund_events as(select count(*) events,count(distinct o.id) orders from public.spry_payment_exceptions e join public.spry_orders o on o.id=e.order_id and o.stripe_payment_intent=e.payment_intent where e.event_type='charge.refunded' and e.created_at>=now()-interval '30 days' and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null and o.paid_at is not null),
workspace_costs as(select p.client_id,count(r.id) receipts,count(r.id) filter(where r.receipt_state='received' and r.reported_microusd is not null) covered,case when count(r.id)>0 and count(r.id)=count(r.id) filter(where r.receipt_state='received' and r.reported_microusd is not null) then sum(r.reported_microusd) end reported_microusd from (select distinct p.client_id from public.spry_assessment_publications p join public.spry_contacts c using(client_id) join public.spry_orders o on o.contact_id=c.id where p.published_at>=now()-interval '30 days' and o.kind='assessment' and o.status='paid' and o.paid_at<=p.published_at and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null order by p.client_id limit 100)p left join public.spry_ai_reservations r on r.client_id=p.client_id group by p.client_id),
matched_orders as(select p.id order_id,p.kind,p.paid_at,c.id evidence_id,c.direct_cost_cents,
 case when p.order_id is not null and p.fee_cents is not null and p.dispute_state in ('none','won') and p.observed_at>=now()-interval '1 day' and p.payment_event_version=p.payment_reconciled_version then p.collected_cents-p.refunded_cents-p.fee_cents end observed_net_cents
 from (select * from paid order by paid_at desc,id limit 50)p left join lateral(select id,direct_cost_cents from public.spry_p3_order_cost_evidence where order_id=p.id order by recorded_at desc,id desc limit 1)c on true),
completed as(select distinct p.client_id,p.published_at from public.spry_assessment_publications p join public.spry_contacts c using(client_id) join public.spry_orders o on o.contact_id=c.id where p.published_at>=now()-interval '30 days' and o.kind='assessment' and o.status='paid' and o.paid_at<=p.published_at and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null),
touches as(select count(*) eligible,count(t.id) reviewed,count(*) filter(where t.exception_touches=0) zero_exception,sum(t.exception_minutes) minutes from completed p left join lateral(select * from public.spry_p3_touch_evidence where client_id=p.client_id and publication_at=p.published_at order by recorded_at desc,id desc limit 1)t on true),
ratings as(select count(*) responses,round(avg(f.score),2) average_score,count(*) filter(where f.score>=4) positive from completed p join public.spry_p3_feedback f on f.client_id=p.client_id and f.publication_at=p.published_at),
month as(select * from public.spry_p3_monthly_evidence order by month desc,recorded_at desc,id desc limit 1),
first_paid as(select contact_id,min(paid_at) first_at from public.spry_orders where kind='assessment' and paid_at is not null and left(stripe_session,8)='cs_live_' and blueprint_test_promotion_id is null and status in ('paid','refunded') group by contact_id),
monthly as(select m.*,(select count(*) from first_paid where first_at>=(m.month::timestamp at time zone 'UTC') and first_at<((m.month+interval '1 month') at time zone 'UTC')) new_buyers from month m)
select jsonb_build_object('version',1,'as_of',now(),'net',to_jsonb(net)||jsonb_build_object('net_cents',case when net.orders>0 and net.orders=covered then net_cents end,'refunded_orders',case when net.orders>0 and net.orders=covered then refunded_orders end,'refunded_order_pct',case when net.orders>0 and net.orders=covered then round(100.0*refunded_orders/net.orders,2) end,'refund_events_30d',refund_events.events,'refund_event_orders_30d',refund_events.orders), 'matched_orders',(select coalesce(jsonb_agg(to_jsonb(x)||jsonb_build_object('contribution_cents',x.observed_net_cents-x.direct_cost_cents,'margin_pct',case when x.observed_net_cents>0 then round(100.0*(x.observed_net_cents-x.direct_cost_cents)/x.observed_net_cents,2) end) order by x.paid_at desc,x.order_id),'[]'::jsonb) from matched_orders x),'workspace_costs',(select coalesce(jsonb_agg(to_jsonb(w) order by w.client_id),'[]'::jsonb) from workspace_costs w),'touches',to_jsonb(touches)||jsonb_build_object('exception_free_pct',case when eligible>0 and eligible=reviewed then round(100.0*zero_exception/eligible,2) end),'ratings',to_jsonb(ratings),'month',(select to_jsonb(m)-'actor'||jsonb_build_object('cac_cents',round(acquisition_cents::numeric/nullif(new_buyers,0),2),'blueprint_contribution_pct',case when blueprint_settled_cents>0 then round(100.0*(blueprint_settled_cents-blueprint_delivery_cents)/blueprint_settled_cents,2) end,'implementation_contribution_pct',case when implementation_settled_cents>0 then round(100.0*(implementation_settled_cents-implementation_delivery_cents)/implementation_settled_cents,2) end,'combined_after_acquisition_cents',blueprint_settled_cents+implementation_settled_cents-blueprint_delivery_cents-implementation_delivery_cents-acquisition_cents) from monthly m)) from net,touches,ratings,refund_events;
$$;

-- Extend the existing worklist only; routes confer no privileges.
alter table public.spry_p3_assignments drop constraint spry_p3_assignments_kind_check;
alter table public.spry_p3_assignments add constraint spry_p3_assignments_kind_check check(kind in ('assessment_exception','strategy_consultation','payment_exception','payment_hold','automation_failure','confirmation_failure','backup_failure'));
create or replace view public.spry_p3_routable as
 select 'assessment_exception'::text as kind,id::text as target,code as label,created_at as due_at from public.spry_assessment_exceptions where state in ('open','reviewed')
 union all select 'strategy_consultation',uid,'Customer-requested strategy consultation',starts_at from public.spry_cal_bookings where kind='strategy' and state='confirmed' and starts_at>=now()
 union all select 'payment_exception',event_id,'Payment exception: verify provider evidence',created_at from public.spry_payment_exceptions where state='open'
 union all select 'payment_hold',client_id::text,'Payment hold: no automatic release',updated_at from public.spry_payment_holds where state in ('active','manual')
 union all select 'automation_failure',id::text,'Automation job requires recovery review',updated_at from public.spry_automation_jobs where state='failed' or (state='running' and lease_until<now())
 union all select 'confirmation_failure',contact_id::text,'Consent confirmation requires review',updated_at from public.spry_confirmation_jobs where state='failed'
 union all select 'backup_failure',event_id::text,'CRM backup requires review',updated_at from public.spry_sheet_backup where state='failed';
revoke all on public.spry_p3_routable from public,anon,authenticated;
grant select on public.spry_p3_routable to service_role;
revoke all on function public.spry_p3_measurement_summary() from public,anon,authenticated;
grant execute on function public.spry_p3_measurement_summary() to service_role;
commit;
