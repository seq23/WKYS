-- Private, append-only reconciliation evidence. No provider or financial mutations.
begin;
create table public.spry_p3_monthly_evidence (
 id uuid primary key, month date not null check(extract(day from month)=1), actor uuid not null,
 evidence_ref text not null check(evidence_ref ~ '^[A-Za-z0-9][A-Za-z0-9._:/ -]{0,159}$'),
 blueprint_settled_cents bigint not null, implementation_settled_cents bigint not null,
 blueprint_delivery_cents bigint not null check(blueprint_delivery_cents>=0), implementation_delivery_cents bigint not null check(implementation_delivery_cents>=0), acquisition_cents bigint not null check(acquisition_cents>=0),
 qualified_visits bigint check(qualified_visits>=0), qualification_definition text,
 recorded_at timestamptz not null default clock_timestamp(),
 check((qualified_visits is null and qualification_definition is null) or (qualified_visits is not null and qualification_definition is not null and length(qualification_definition) between 10 and 240))
);
create index on public.spry_p3_monthly_evidence(month,recorded_at desc,id);
create table public.spry_p3_feedback (
 client_id uuid primary key references public.spry_clients(id) on delete cascade,
 score integer not null check(score between 1 and 5), publication_at timestamptz not null, recorded_at timestamptz not null default now()
);
create table public.spry_p3_touch_evidence (
 id uuid primary key, client_id uuid not null references public.spry_clients(id) on delete cascade,
 publication_at timestamptz not null, actor uuid not null,
 exception_touches integer not null check(exception_touches between 0 and 10000), exception_minutes integer not null check(exception_minutes between 0 and 1000000),
 evidence_ref text not null check(evidence_ref ~ '^[A-Za-z0-9][A-Za-z0-9._:/ -]{0,159}$'), recorded_at timestamptz not null default clock_timestamp(),
 check((exception_touches=0 and exception_minutes=0) or (exception_touches>0 and exception_minutes>=exception_touches))
);
create index on public.spry_p3_touch_evidence(client_id,publication_at,recorded_at desc,id);
create table public.spry_p3_assignments (
 id uuid primary key, kind text not null check(kind in ('assessment_exception','strategy_consultation')), target text not null,
 actor uuid not null, assignee uuid, recorded_at timestamptz not null default clock_timestamp(),
 check(length(target) between 1 and 200)
);
create index on public.spry_p3_assignments(kind,target,recorded_at desc,id);
do $$ declare t text;begin foreach t in array array['spry_p3_monthly_evidence','spry_p3_feedback','spry_p3_touch_evidence','spry_p3_assignments'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 execute format('grant select,insert on public.%I to service_role',t);
end loop;end $$;
-- Only a confirmed paying customer in their own live workspace may submit one private rating.
create function public.spry_p3_feedback_eligible(p_client uuid,p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.spry_memberships m join auth.users u on u.id=m.user_id
 join public.spry_contacts c on c.client_id=m.client_id and lower(c.email)=lower(u.email)
 join public.spry_orders o on o.contact_id=c.id join public.spry_assessment_publications p on p.client_id=c.client_id
 join public.spry_clients cl on cl.id=c.client_id join public.spry_assessments a on a.client_id=c.client_id
 where m.client_id=p_client and m.user_id=p_user and u.email_confirmed_at is not null and cl.service_tier<>'suspended' and a.status='published'
 and o.kind='assessment' and o.status='paid' and o.paid_at<=p.published_at and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null);
$$;
create function public.spry_p3_rate(p_client uuid,p_user uuid,p_score integer) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if p_score is null or p_score not between 1 and 5 or not public.spry_p3_feedback_eligible(p_client,p_user) then return false;end if;
 insert into public.spry_p3_feedback(client_id,score,publication_at) select client_id,p_score,published_at from public.spry_assessment_publications where client_id=p_client on conflict do nothing;
 return exists(select 1 from public.spry_p3_feedback where client_id=p_client and score=p_score);
end $$;
-- Closed UTC month reconciliation: signed bank settlements and direct costs, NOT estimates.
-- Inputs are owner-attested aggregate receipts; source reference must point to private evidence outside this table.
create function public.spry_p3_record_month(p_id uuid,p_actor uuid,p_month date,p_ref text,p_blueprint_net bigint,p_implementation_net bigint,p_blueprint_cost bigint,p_implementation_cost bigint,p_acquisition bigint,p_visits bigint,p_definition text,p_expected uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
declare prev uuid; old public.spry_p3_monthly_evidence;
begin
 if not exists(select 1 from public.spry_blueprint_owners o join public.spry_founders f using(user_id) where o.user_id=p_actor) then return false;end if;
 if p_month is null or p_month>=date_trunc('month',now() at time zone 'UTC')::date or p_month<date '2020-01-01' then return false;end if;
 perform pg_advisory_xact_lock(73945231);
 select * into old from public.spry_p3_monthly_evidence where id=p_id;
 if found then return (old.actor,old.month,old.evidence_ref,old.blueprint_settled_cents,old.implementation_settled_cents,old.blueprint_delivery_cents,old.implementation_delivery_cents,old.acquisition_cents,old.qualified_visits,old.qualification_definition) is not distinct from (p_actor,p_month,p_ref,p_blueprint_net,p_implementation_net,p_blueprint_cost,p_implementation_cost,p_acquisition,p_visits,p_definition);end if;
 select id into prev from public.spry_p3_monthly_evidence where month=p_month order by recorded_at desc,id desc limit 1;
 if prev is distinct from p_expected then return false;end if;
 insert into public.spry_p3_monthly_evidence(id,month,actor,evidence_ref,blueprint_settled_cents,implementation_settled_cents,blueprint_delivery_cents,implementation_delivery_cents,acquisition_cents,qualified_visits,qualification_definition) values(p_id,p_month,p_actor,p_ref,p_blueprint_net,p_implementation_net,p_blueprint_cost,p_implementation_cost,p_acquisition,p_visits,p_definition);
 return true;
end $$;
-- Only an actual completed live Blueprint can be reviewed for exception-only manual work.
create function public.spry_p3_touch(p_id uuid,p_actor uuid,p_client uuid,p_publication timestamptz,p_touches integer,p_minutes integer,p_ref text,p_expected uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
declare prev uuid; old public.spry_p3_touch_evidence;
begin
 if not exists(select 1 from public.spry_blueprint_owners o join public.spry_founders f using(user_id) where o.user_id=p_actor) then return false;end if;
 perform pg_advisory_xact_lock(73945232);
 select * into old from public.spry_p3_touch_evidence where id=p_id;
 if found then return (old.actor,old.client_id,old.publication_at,old.exception_touches,old.exception_minutes,old.evidence_ref) is not distinct from (p_actor,p_client,p_publication,p_touches,p_minutes,p_ref);end if;
 if not exists(select 1 from public.spry_assessment_publications p join public.spry_contacts c using(client_id) join public.spry_orders o on o.contact_id=c.id where p.client_id=p_client and p.published_at=p_publication and o.kind='assessment' and o.status='paid' and o.paid_at<=p.published_at and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null) then return false;end if;
 select id into prev from public.spry_p3_touch_evidence where client_id=p_client and publication_at=p_publication order by recorded_at desc,id desc limit 1;
 if prev is distinct from p_expected then return false;end if;
 insert into public.spry_p3_touch_evidence(id,client_id,publication_at,actor,exception_touches,exception_minutes,evidence_ref) values(p_id,p_client,p_publication,p_actor,p_touches,p_minutes,p_ref);return true;
end $$;
-- Work routing is an overlay, not delegation of approval/payment/provider privileges.
create view public.spry_p3_routable as
 select 'assessment_exception'::text as kind,id::text as target,code as label,created_at as due_at from public.spry_assessment_exceptions where state in ('open','reviewed')
 union all select 'strategy_consultation',uid,'Customer-requested strategy consultation',starts_at from public.spry_cal_bookings where kind='strategy' and state='confirmed' and starts_at>=now();
revoke all on public.spry_p3_routable from public,anon,authenticated,service_role;
grant select on public.spry_p3_routable to service_role;
create function public.spry_p3_assign(p_id uuid,p_actor uuid,p_kind text,p_target text,p_assignee uuid,p_expected uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
declare prev uuid; old public.spry_p3_assignments;
begin
 if not exists(select 1 from public.spry_blueprint_owners o join public.spry_founders f using(user_id) where o.user_id=p_actor) then return false;end if;
 if p_assignee is not null and not exists(select 1 from public.spry_founders where user_id=p_assignee) then return false;end if;
 perform pg_advisory_xact_lock(73945233);
 select * into old from public.spry_p3_assignments where id=p_id;
 if found then return (old.actor,old.kind,old.target,old.assignee) is not distinct from (p_actor,p_kind,p_target,p_assignee);end if;
 if not exists(select 1 from public.spry_p3_routable where kind=p_kind and target=p_target) then return false;end if;
 select id into prev from public.spry_p3_assignments where kind=p_kind and target=p_target order by recorded_at desc,id desc limit 1;
 if prev is distinct from p_expected then return false;end if;
 insert into public.spry_p3_assignments(id,kind,target,actor,assignee) values(p_id,p_kind,p_target,p_actor,p_assignee);return true;
end $$;
create function public.spry_p3_worklist() returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select r.*,a.id as assignment_id,a.assignee, (a.assignee is not null and not exists(select 1 from public.spry_founders f where f.user_id=a.assignee)) as assignee_revoked from public.spry_p3_routable r left join lateral(select id,assignee from public.spry_p3_assignments where kind=r.kind and target=r.target order by recorded_at desc,id desc limit 1)a on true order by r.due_at,r.target limit 100)x;
$$;
create function public.spry_p3_measurement_summary() returns jsonb
language sql stable security invoker set search_path='' as $$
with paid as (
 select o.id,o.contact_id,o.kind,o.paid_at,f.order_id,f.collected_cents,f.refunded_cents,f.fee_cents,f.dispute_state,f.observed_at
 from public.spry_orders o left join public.spry_financial_observations f on f.order_id=o.id and f.intent_id=o.stripe_payment_intent
 where o.paid_at>=now()-interval '30 days' and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null and o.status in ('paid','refunded')
), net as(select count(*) orders,count(*) filter(where order_id is not null and fee_cents is not null and dispute_state in ('none','won') and observed_at>=now()-interval '1 day') covered,
 sum(collected_cents-refunded_cents-fee_cents) net_cents from paid),
completed as(select distinct p.client_id,p.published_at from public.spry_assessment_publications p join public.spry_contacts c using(client_id) join public.spry_orders o on o.contact_id=c.id where p.published_at>=now()-interval '30 days' and o.kind='assessment' and o.status='paid' and o.paid_at<=p.published_at and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null),
touches as(select count(*) eligible,count(t.id) reviewed,count(*) filter(where t.exception_touches=0) zero_exception,sum(t.exception_minutes) minutes from completed p left join lateral(select * from public.spry_p3_touch_evidence where client_id=p.client_id and publication_at=p.published_at order by recorded_at desc,id desc limit 1)t on true),
ratings as(select count(*) responses,round(avg(f.score),2) average_score,count(*) filter(where f.score>=4) positive from completed p join public.spry_p3_feedback f on f.client_id=p.client_id and f.publication_at=p.published_at),
month as(select * from public.spry_p3_monthly_evidence order by month desc,recorded_at desc,id desc limit 1),
first_paid as(select contact_id,min(paid_at) first_at from public.spry_orders where kind='assessment' and paid_at is not null and left(stripe_session,8)='cs_live_' and blueprint_test_promotion_id is null and status in ('paid','refunded') group by contact_id),
monthly as(select m.*,(select count(*) from first_paid where first_at>=(m.month::timestamp at time zone 'UTC') and first_at<((m.month+interval '1 month') at time zone 'UTC')) new_buyers from month m)
select jsonb_build_object('version',1,'as_of',now(),'net',to_jsonb(net)||jsonb_build_object('net_cents',case when orders>0 and orders=covered then net_cents end),'touches',to_jsonb(touches)||jsonb_build_object('exception_free_pct',case when eligible>0 and eligible=reviewed then round(100.0*zero_exception/eligible,2) end),'ratings',to_jsonb(ratings),'month',(select to_jsonb(m)-'actor'||jsonb_build_object('cac_cents',round(acquisition_cents::numeric/nullif(new_buyers,0),2),'blueprint_contribution_pct',case when blueprint_settled_cents>0 then round(100.0*(blueprint_settled_cents-blueprint_delivery_cents)/blueprint_settled_cents,2) end,'implementation_contribution_pct',case when implementation_settled_cents>0 then round(100.0*(implementation_settled_cents-implementation_delivery_cents)/implementation_settled_cents,2) end,'combined_after_acquisition_cents',blueprint_settled_cents+implementation_settled_cents-blueprint_delivery_cents-implementation_delivery_cents-acquisition_cents) from monthly m)) from net,touches,ratings;
$$;
-- Reuse immutable daily digest; keep old snapshots and original summary contract unchanged.
create or replace function public.spry_p3_save_digest() returns boolean
language plpgsql security invoker set search_path='' as $$
declare d date:=(now() at time zone 'UTC')::date;
begin
 if not exists(select 1 from public.spry_automation_settings where id and not paused) then return false;end if;
 if exists(select 1 from public.spry_p3_daily_digest where day=d) then return false;end if;
 perform pg_advisory_xact_lock(73945193);
 insert into public.spry_p3_daily_digest(day,metrics) values(d,public.spry_p3_conversion_summary()||jsonb_build_object('measurement',public.spry_p3_measurement_summary())) on conflict do nothing;return found;
end $$;
revoke all on function public.spry_p3_feedback_eligible(uuid,uuid),public.spry_p3_rate(uuid,uuid,integer),public.spry_p3_record_month(uuid,uuid,date,text,bigint,bigint,bigint,bigint,bigint,bigint,text,uuid),public.spry_p3_touch(uuid,uuid,uuid,timestamptz,integer,integer,text,uuid),public.spry_p3_assign(uuid,uuid,text,text,uuid,uuid),public.spry_p3_worklist(),public.spry_p3_measurement_summary() from public,anon,authenticated;
grant execute on function public.spry_p3_feedback_eligible(uuid,uuid),public.spry_p3_rate(uuid,uuid,integer),public.spry_p3_record_month(uuid,uuid,date,text,bigint,bigint,bigint,bigint,bigint,bigint,text,uuid),public.spry_p3_touch(uuid,uuid,uuid,timestamptz,integer,integer,text,uuid),public.spry_p3_assign(uuid,uuid,text,text,uuid,uuid),public.spry_p3_worklist(),public.spry_p3_measurement_summary() to service_role;
create function public.spry_p3_touch_worklist() returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select distinct p.client_id,p.published_at,t.id as evidence_id,t.exception_touches,t.exception_minutes from public.spry_assessment_publications p join public.spry_contacts c using(client_id) join public.spry_orders o on o.contact_id=c.id left join lateral(select id,exception_touches,exception_minutes from public.spry_p3_touch_evidence where client_id=p.client_id and publication_at=p.published_at order by recorded_at desc,id desc limit 1)t on true where p.published_at>=now()-interval '30 days' and o.kind='assessment' and o.status='paid' and o.paid_at<=p.published_at and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null order by p.published_at desc,p.client_id limit 100)x;
$$;
revoke all on function public.spry_p3_touch_worklist() from public,anon,authenticated;
grant execute on function public.spry_p3_touch_worklist() to service_role;
commit;
