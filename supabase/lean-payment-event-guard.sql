-- Invalidate provider observations when authenticated payment exception receipts arrive.
-- No provider read or webhook by itself is treated as proof of entitlement restoration.
begin;
alter table public.spry_orders add column payment_event_version bigint not null default 0 check(payment_event_version>=0);
alter table public.spry_orders add column payment_reconciled_version bigint not null default 0 check(payment_reconciled_version>=0 and payment_reconciled_version<=payment_event_version);
alter table public.spry_orders add column payment_reconciliation_failures integer not null default 0 check(payment_reconciliation_failures between 0 and 12);
alter table public.spry_orders add column payment_reconciliation_retry_at timestamptz;
-- Historical exception receipts must be reconciled again, not silently certified.
update public.spry_orders o set payment_event_version=1
where o.status<>'canceled' and exists(select 1 from public.spry_payment_exceptions e
 where e.order_id=o.id or (o.stripe_payment_intent is not null and e.payment_intent=o.stripe_payment_intent));

create function public.spry_invalidate_payment_observation() returns trigger
language plpgsql security invoker set search_path='' as $$
declare oid uuid; wid uuid;
begin
 if tg_op='UPDATE' then
  if new.order_id is not distinct from old.order_id then return new; end if;
 end if;
 -- On late association, the order becomes dirty in the same payment transaction.
 oid:=new.order_id;
 if oid is null and new.payment_intent is not null then
  select id into oid from public.spry_orders where stripe_payment_intent=new.payment_intent;
 end if;
 if oid is null then return new; end if;
 -- Acquire the same order then workspace locks as the observation RPC. No event
 -- can invalidate one order while another order is restoring that workspace.
 perform 1 from public.spry_orders where id=oid and status<>'canceled' for update;
 if not found then return new; end if;
 select c.client_id into wid from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id where o.id=oid;
 if wid is not null then perform 1 from public.spry_clients where id=wid for update; end if;
 update public.spry_orders set payment_event_version=payment_event_version+1,payment_reconciliation_failures=0,payment_reconciliation_retry_at=null where id=oid;
 return new;
end $$;
create trigger spry_invalidate_payment_observation after insert or update of order_id on public.spry_payment_exceptions
for each row execute function public.spry_invalidate_payment_observation();

create or replace function public.spry_observe_payment(p_order uuid,p_intent text,p_collected bigint,p_refunded bigint,p_fee bigint,p_dispute text) returns void language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; wid uuid; w public.spry_clients%rowtype; h public.spry_payment_holds%rowtype; bad boolean; complete boolean; begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.paid_at is null or o.stripe_payment_intent is distinct from p_intent or p_refunded>p_collected or p_collected<0 or p_refunded<0 then raise exception 'payment observation mismatch'; end if;
 select client_id into wid from public.spry_contacts where id=o.contact_id;
 select * into w from public.spry_clients where id=wid for update;
 insert into public.spry_financial_observations(order_id,intent_id,collected_cents,refunded_cents,fee_cents,dispute_state,currency) values(o.id,p_intent,p_collected,p_refunded,p_fee,p_dispute,'usd') on conflict(order_id) do update set collected_cents=excluded.collected_cents,refunded_cents=excluded.refunded_cents,fee_cents=excluded.fee_cents,dispute_state=excluded.dispute_state,observed_at=now();
 if wid is null then return; end if;
 bad:=exists(select 1 from public.spry_orders x join public.spry_financial_observations f on f.order_id=x.id where x.contact_id=o.contact_id and (f.dispute_state in ('open','lost') or f.collected_cents-f.refunded_cents<x.amount) and x.paid_at is not null);
 complete:=not exists(select 1 from public.spry_orders x left join public.spry_financial_observations f on f.order_id=x.id where x.contact_id=o.contact_id and x.paid_at is not null and (x.payment_event_version<>x.payment_reconciled_version or f.order_id is null or f.observed_at<now()-interval '1 day' or f.dispute_state not in ('none','won') or f.collected_cents-f.refunded_cents<x.amount));
 select * into h from public.spry_payment_holds where client_id=wid for update;
 if bad and w.service_tier in ('assessment','implementation') then
  insert into public.spry_payment_holds(client_id,prior_tier,state,reason) values(wid,w.service_tier,'active','Verified payment shortfall or dispute') on conflict(client_id) do update set prior_tier=excluded.prior_tier,state='active',reason=excluded.reason,updated_at=now() where spry_payment_holds.state<>'manual';
  update public.spry_clients set service_tier='suspended' where id=wid;
 elsif not bad and complete and h.state='active' and w.service_tier='suspended' and (select auto_restore_enabled from public.spry_commercial_settings where id) and not exists(select 1 from public.spry_payment_exceptions e join public.spry_orders x on x.id=e.order_id where x.contact_id=o.contact_id and e.state='suspended') then
  update public.spry_clients set service_tier=h.prior_tier where id=wid;
  update public.spry_payment_holds set state='restored',updated_at=now() where client_id=wid;
 end if;
end $$;

-- Read the exact event version BEFORE any remote calls and compare it atomically
-- alongside the existing observation timestamp. An intervening webhook or worker
-- supersedes the result; a fresh provider read is then necessary.
create function public.spry_observe_payment_versioned(p_order uuid,p_intent text,p_collected bigint,p_refunded bigint,p_fee bigint,p_dispute text,p_expected_at timestamptz,p_expected_event_version bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; actual_at timestamptz; wid uuid;
begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.paid_at is null or o.stripe_payment_intent is distinct from p_intent then raise exception 'payment order mismatch'; end if;
 if o.payment_event_version is distinct from p_expected_event_version then return false; end if;
 select observed_at into actual_at from public.spry_financial_observations where order_id=p_order;
 if actual_at is distinct from p_expected_at then return false; end if;
 select client_id into wid from public.spry_contacts where id=o.contact_id;
 if wid is not null then perform 1 from public.spry_clients where id=wid for update; end if;
 update public.spry_orders set payment_reconciled_version=o.payment_event_version,payment_reconciliation_failures=0,payment_reconciliation_retry_at=null where id=p_order;
 perform public.spry_observe_payment(p_order,p_intent,p_collected,p_refunded,p_fee,p_dispute);
 update public.spry_financial_observations set observed_at=greatest(clock_timestamp(),coalesce(actual_at + interval '1 microsecond',clock_timestamp())) where order_id=p_order;
 return true;
end $$;
-- Failed provider lookups are not observations. Back off without acknowledging
-- an exception or releasing a hold. A fresh webhook clears the backoff.
create function public.spry_defer_payment_reconciliation(p_order uuid,p_expected_at timestamptz,p_expected_event_version bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; actual_at timestamptz;
begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.paid_at is null or o.status='canceled' then return false; end if;
 if o.payment_event_version is distinct from p_expected_event_version then return false; end if;
 select observed_at into actual_at from public.spry_financial_observations where order_id=p_order;
 if actual_at is distinct from p_expected_at then return false; end if;
 if o.payment_reconciliation_retry_at>clock_timestamp() then return true; end if;
 update public.spry_orders set payment_reconciliation_failures=least(o.payment_reconciliation_failures+1,12),
  payment_reconciliation_retry_at=clock_timestamp()+pg_catalog.make_interval(mins=>least(60,5*(1<<least(o.payment_reconciliation_failures,4))))
 where id=p_order;
 return true;
end $$;
revoke all on function public.spry_defer_payment_reconciliation(uuid,timestamptz,bigint) from public,anon,authenticated;
grant execute on function public.spry_defer_payment_reconciliation(uuid,timestamptz,bigint) to service_role;
revoke all on function public.spry_invalidate_payment_observation(), public.spry_observe_payment_versioned(uuid,text,bigint,bigint,bigint,text,timestamptz,bigint) from public,anon,authenticated;
grant execute on function public.spry_invalidate_payment_observation(), public.spry_observe_payment_versioned(uuid,text,bigint,bigint,bigint,text,timestamptz,bigint) to service_role;
commit;
