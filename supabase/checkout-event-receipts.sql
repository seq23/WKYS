-- Apply after checkout-event-reconciliation.sql. No historical receipts are fabricated.
begin;
create table public.spry_checkout_event_receipts (
 event_id text primary key,
 order_id uuid not null references public.spry_orders(id),
 session_id text not null,
 payment_intent text not null,
 amount integer not null check(amount>0),
 result jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.spry_checkout_event_receipts enable row level security;
revoke all on public.spry_checkout_event_receipts from public,anon,authenticated,service_role;
grant select,insert on public.spry_checkout_event_receipts to service_role;
create or replace function public.spry_apply_checkout_event(p_order uuid,p_session text,p_amount integer,p_email text,p_intent text,p_event text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; c public.spry_contacts%rowtype; wid uuid; e public.spry_payment_exceptions%rowtype; receipt public.spry_checkout_event_receipts%rowtype; result jsonb;
begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found then raise exception 'unknown order'; end if;
 select * into c from public.spry_contacts where id=o.contact_id;
 if not found or p_amount is distinct from o.amount or lower(p_email) is distinct from lower(c.email)
 or p_event is null or p_event !~ '^evt_[A-Za-z0-9]+$' or p_intent is null or p_intent !~ '^pi_[A-Za-z0-9]+$'
 or p_session is null or p_session !~ '^cs_live_[A-Za-z0-9]+$' then raise exception 'payment mismatch'; end if;
 -- Serialize identical event IDs even when conflicting orders are supplied.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_event, 0));
 select * into receipt from public.spry_checkout_event_receipts where event_id=p_event;
 if found then
  if receipt.order_id is distinct from p_order or receipt.session_id is distinct from p_session
   or receipt.payment_intent is distinct from p_intent or receipt.amount is distinct from p_amount
   then raise exception 'event receipt conflict'; end if;
  return receipt.result;
 end if;
 if exists(select 1 from public.spry_checkout_rotations where order_id=p_order and (previous_session=p_session or next_session is null)) then
  insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id)
  values(p_event,'checkout.rotation_paid_hold',p_session,p_intent,p_order) on conflict(event_id) do nothing;
  select * into e from public.spry_payment_exceptions where event_id=p_event;
  if e.event_type<>'checkout.rotation_paid_hold' or e.order_id is distinct from p_order or e.provider_object is distinct from p_session or e.payment_intent is distinct from p_intent then raise exception 'event conflict'; end if;
  result:=jsonb_build_object('state','held');
  insert into public.spry_checkout_event_receipts(event_id,order_id,session_id,payment_intent,amount,result)
  values(p_event,p_order,p_session,p_intent,p_amount,result);
  return result;
 end if;
 if exists(select 1 from public.spry_payment_exceptions where order_id=p_order and event_type='checkout.rotation_paid_hold') then
  insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id)
  values(p_event,'checkout.rotation_paid_hold',p_session,p_intent,p_order) on conflict(event_id) do nothing;
  select * into e from public.spry_payment_exceptions where event_id=p_event;
  if e.event_type<>'checkout.rotation_paid_hold' or e.order_id is distinct from p_order or e.provider_object is distinct from p_session or e.payment_intent is distinct from p_intent then raise exception 'event conflict'; end if;
  result:=jsonb_build_object('state','held');
  insert into public.spry_checkout_event_receipts(event_id,order_id,session_id,payment_intent,amount,result)
  values(p_event,p_order,p_session,p_intent,p_amount,result);
  return result;
 end if;
 wid:=public.spry_apply_rotated_payment(p_order,p_session,p_amount,p_email,p_intent);
 result:=jsonb_build_object('state','applied','workspace',wid);
 insert into public.spry_checkout_event_receipts(event_id,order_id,session_id,payment_intent,amount,result)
 values(p_event,p_order,p_session,p_intent,p_amount,result);
 return result;
end $$;
commit;
