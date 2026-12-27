-- Additive. A Stripe invoice paid in full opens the same paid Blueprint order a card checkout does.
-- The server reads the invoice from Stripe first (server/invoice-order.mjs). This records it, once, and then
-- hands the order to the card path's own function (spry_apply_payment_v2): one paid path, not two.
alter table public.spry_orders add column if not exists stripe_invoice text unique check(stripe_invoice is null or stripe_invoice ~ '^in_[A-Za-z0-9]+$');
alter table public.spry_orders add column if not exists invoice_record jsonb;

create or replace function public.spry_apply_invoice_payment(p_email text,p_name text,p_invoice text,p_intent text,p_amount integer,p_record jsonb,p_replaced_session text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare e text:=lower(btrim(p_email)); o public.spry_orders%rowtype; c public.spry_contacts%rowtype; wid uuid;
begin
 if e is null or e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or length(e)>254
  or p_invoice is null or p_invoice !~ '^in_[A-Za-z0-9]+$' or p_intent is null or p_intent !~ '^pi_[A-Za-z0-9]+$'
  or p_amount is distinct from 150000
  or jsonb_typeof(p_record) is distinct from 'object' or coalesce(p_record->>'buying_for','') not in ('company','portfolio')
  or length(btrim(coalesce(p_record->>'bill_to',''))) not between 2 and 160
 then return jsonb_build_object('refused','INVOICE_INPUT'); end if;
 -- Two clicks at once, or two invoices for one person, wait for each other.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('spry-invoice:'||p_invoice,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('spry-invoice-email:'||e,0));
 select * into o from public.spry_orders where stripe_invoice=p_invoice for update;
 if found then
  select * into c from public.spry_contacts where id=o.contact_id;
  if c.email is distinct from e then return jsonb_build_object('refused','INVOICE_OTHER_EMAIL'); end if;
  return jsonb_build_object('order',o.id,'workspace',c.client_id,'status',o.status,'opened',false);
 end if;
 if exists(select 1 from public.spry_orders where stripe_payment_intent=p_intent) then return jsonb_build_object('refused','INVOICE_PAYMENT_USED'); end if;
 insert into public.spry_contacts(email,name,company,source)
  values(e,coalesce(nullif(btrim(p_name),''),split_part(e,'@',1)),btrim(p_record->>'bill_to'),'invoice') on conflict(email) do nothing;
 select * into c from public.spry_contacts where email=e for update;
 if c.stage='closed' then return jsonb_build_object('refused','INVOICE_CONTACT_CLOSED'); end if;
 if exists(select 1 from public.spry_orders where contact_id=c.id and kind='assessment' and status in ('paid','comped'))
 then return jsonb_build_object('refused','INVOICE_ALREADY_HOLDS'); end if;
 select * into o from public.spry_orders where contact_id=c.id and kind='assessment' and status='pending' for update;
 if found then
  -- The server has already closed the card checkout it saw; a different one means the order moved meanwhile.
  if o.stripe_session is distinct from p_replaced_session
   or exists(select 1 from public.spry_checkout_rotations where order_id=o.id and next_session is null)
  then return jsonb_build_object('refused','INVOICE_CHECKOUT_CHANGED'); end if;
  if o.amount<>p_amount or o.blueprint_test_promotion_id is not null then return jsonb_build_object('refused','INVOICE_DISCOUNTED_ORDER'); end if;
  update public.spry_orders set stripe_session=null where id=o.id;
 else
  insert into public.spry_orders(contact_id,kind,amount) values(c.id,'assessment',p_amount) returning * into o;
 end if;
 update public.spry_orders set stripe_invoice=p_invoice,invoice_record=p_record where id=o.id;
 wid:=public.spry_apply_payment_v2(o.id,null,p_amount,e,p_intent);
 insert into public.spry_funnel_audit(action,target) values('payment_invoice',wid);
 return jsonb_build_object('order',o.id,'workspace',wid,'status','paid','opened',true);
end $$;
revoke all on function public.spry_apply_invoice_payment(text,text,text,text,integer,jsonb,text) from public,anon,authenticated;
grant execute on function public.spry_apply_invoice_payment(text,text,text,text,integer,jsonb,text) to service_role;

-- A Blueprint paid by invoice counts toward a later Transformation exactly as a card one does. Same function as
-- post-purchase-drip-referral.sql; the one change is the credit order's proof of live payment.
create or replace function spry_private.wl_p4_paid(p_order uuid, p_client uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(
    select 1
    from public.spry_orders o
    join public.spry_contacts c on c.id = o.contact_id
    join public.spry_clients w on w.id = c.client_id
    join public.spry_financial_observations f on f.order_id = o.id
    where o.id = p_order
      and w.id = p_client
      and w.service_tier = 'implementation'
      and c.stage <> 'closed'
      and o.kind = 'implementation'
      and o.status = 'paid'
      and o.paid_at is not null
      and left(o.stripe_session, 8) = 'cs_live_'
      and o.blueprint_test_promotion_id is null
      and (o.amount in (850000, 860000, 865000, 1000000) or o.p4_partnership_request_id is not null)
      and o.payment_event_version = o.payment_reconciled_version
      and f.observed_at >= now() - interval '1 day'
      and f.collected_cents = o.amount
      and greatest(0, f.refunded_cents - spry_private.goodwill_refunded_cents(o.id)) = 0
      and f.dispute_state in ('none', 'won')
      and public.spry_implementation_signature_ready(o.id)
      and not exists(select 1 from public.spry_payment_holds h where h.client_id = w.id and h.state <> 'restored')
      and (
        (o.p4_partnership_request_id is not null and o.blueprint_credit_order_id is null and exists(select 1 from public.spry_commercial_settings where id and p4_structured_packet_enabled))
        or (o.amount = 1000000 and o.blueprint_credit_order_id is null)
        or (o.amount in (850000, 860000, 865000) and exists(
          select 1
          from public.spry_orders b
          join public.spry_financial_observations bf on bf.order_id = b.id
          where b.id = o.blueprint_credit_order_id
            and b.contact_id = o.contact_id
            and b.kind = 'assessment'
            and b.status = 'paid'
            and b.amount in (135000, 140000, 150000)
            and o.amount = 1000000 - b.amount
            and b.paid_at is not null
            and b.blueprint_test_promotion_id is null
            and (left(b.stripe_session, 8) = 'cs_live_' or b.stripe_invoice is not null)
            and b.payment_event_version = b.payment_reconciled_version
            and bf.observed_at >= now() - interval '1 day'
            and bf.collected_cents = b.amount
            and greatest(0, bf.refunded_cents - spry_private.goodwill_refunded_cents(b.id)) = 0
            and bf.dispute_state in ('none', 'won')
        ))
      )
  );
$$;
insert into public.spry_schema_version(migration) values('invoice-paid') on conflict do nothing;
