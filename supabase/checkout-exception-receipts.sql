begin;
create table public.spry_checkout_exception_receipts (
 event_id text primary key references public.spry_payment_exceptions(event_id),
 supplied_order uuid, created_at timestamptz not null default now()
);
alter table public.spry_checkout_exception_receipts enable row level security;
revoke all on public.spry_checkout_exception_receipts from public,anon,authenticated,service_role;
grant select,insert on public.spry_checkout_exception_receipts to service_role;
create or replace function public.spry_record_payment_exception(p_event text,p_type text,p_object text,p_intent text,p_order uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare oid uuid; matches integer; e public.spry_payment_exceptions%rowtype; rec public.spry_checkout_exception_receipts%rowtype;
begin
 if p_event is null or p_event !~ '^evt_[A-Za-z0-9]+$' or p_object is null or length(p_object)>255
 or p_type is null or p_type not in ('charge.refunded','charge.dispute.created','charge.dispute.closed','checkout.session.expired','checkout.session.async_payment_failed')
 or (p_intent is not null and p_intent !~ '^pi_[A-Za-z0-9]+$') then raise exception 'invalid exception event'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_event,0));
 if exists(select 1 from public.spry_checkout_event_receipts where event_id=p_event) then raise exception 'event category conflict'; end if;
 select * into e from public.spry_payment_exceptions where event_id=p_event;
 if found then
  if e.event_type is distinct from p_type or e.provider_object is distinct from p_object or e.payment_intent is distinct from p_intent then raise exception 'exception identity conflict'; end if;
  select * into rec from public.spry_checkout_exception_receipts where event_id=p_event;
  if found and rec.supplied_order is distinct from p_order then raise exception 'exception metadata conflict'; end if;
  -- Legacy events lack original metadata; do not fabricate a receipt or alter their outcome.
  return;
 end if;
 select count(*) into matches from public.spry_orders where (p_intent is not null and stripe_payment_intent=p_intent) or (p_order is not null and id=p_order and stripe_session=p_object);
 if matches>1 then raise exception 'ambiguous exception order'; end if;
 select id into oid from public.spry_orders where (p_intent is not null and stripe_payment_intent=p_intent) or (p_order is not null and id=p_order and stripe_session=p_object);
 insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id) values(p_event,p_type,p_object,p_intent,oid);
 insert into public.spry_checkout_exception_receipts(event_id,supplied_order) values(p_event,p_order);
end $$;
-- Prevent success receipts from reusing a non-success event ID, including legacy exceptions.
create function public.spry_guard_success_event_category() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.spry_payment_exceptions where event_id=new.event_id and event_type<>'checkout.rotation_paid_hold') then raise exception 'event category conflict'; end if;
 return new;
end $$;
create trigger spry_guard_success_event_category before insert on public.spry_checkout_event_receipts for each row execute function public.spry_guard_success_event_category();
commit;
