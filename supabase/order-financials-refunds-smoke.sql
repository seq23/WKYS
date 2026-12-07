-- Rollback-only PostgreSQL smoke test for order-financials-refunds.sql.
-- Proves:
-- 1. Recording a $100 goodwill_courtesy refund (preserves_entitlement=true) on a $1,500 order
--    and running spry_observe_payment does NOT suspend the client or create a payment hold.
-- 2. Recording a full/cancellation refund (preserves_entitlement=false) DOES still mark
--    the order bad and suspend the client with an active payment hold.
begin;
do $$
declare
 c uuid;
 w uuid;
 o uuid;
 em text := gen_random_uuid()::text || '@example.invalid';
 pi text;
 tier text;
 hold_cnt integer;
begin
 c := public.spry_capture(gen_random_uuid(), em, 'Synthetic Refund Smoke Co', '', 'profile', '{}'::jsonb);
 insert into public.spry_orders(contact_id, kind, amount) values(c, 'assessment', 150000) returning id into o;
 pi := 'pi_' || replace(o::text, '-', '');
 w := public.spry_apply_payment_v2(o, 'cs_live_' || replace(o::text, '-', ''), 150000, em, pi);

 -- 1. $100 goodwill courtesy refund preserving entitlement
 insert into public.spry_order_refunds(
  order_id, client_id, amount_cents, refund_kind, preserves_entitlement,
  stripe_refund_id, idempotency_key, reason, net_retained_snapshot_cents
 ) values (
  o, w, 10000, 'goodwill_courtesy', true,
  're_smoke_goodwill_' || replace(o::text, '-', ''),
  'idem-goodwill-' || o::text,
  'Courtesy schedule adjustment for extended review queue.',
  135000
 );

 if spry_private.goodwill_refunded_cents(o) <> 10000 then
  raise exception 'goodwill_refunded_cents did not sum $100 courtesy refund';
 end if;

 perform public.spry_observe_payment(o, pi, 150000, 10000, 4380, 'none');

 select service_tier into tier from public.spry_clients where id = w;
 if tier <> 'assessment' then
  raise exception 'goodwill_courtesy refund suspended client (tier=%)', tier;
 end if;
 select count(*) into hold_cnt from public.spry_payment_holds where client_id = w and state = 'active';
 if hold_cnt <> 0 then
  raise exception 'goodwill_courtesy refund created an active payment hold';
 end if;

 -- 2. Non-goodwill cancellation refund (preserves_entitlement=false) MUST still suspend & create payment hold
 insert into public.spry_order_refunds(
  order_id, client_id, amount_cents, refund_kind, preserves_entitlement,
  stripe_refund_id, idempotency_key, reason, net_retained_snapshot_cents
 ) values (
  o, w, 140000, 'cancellation_24h', false,
  're_smoke_cancel_' || replace(o::text, '-', ''),
  'idem-cancel-' || o::text,
  'Pre-delivery cancellation within 24-hour refund window.',
  0
 );

 perform public.spry_observe_payment(o, pi, 150000, 150000, 4380, 'none');

 select service_tier into tier from public.spry_clients where id = w;
 if tier <> 'suspended' then
  raise exception 'full cancellation refund did not suspend client (tier=%)', tier;
 end if;
 select count(*) into hold_cnt from public.spry_payment_holds where client_id = w and state = 'active';
 if hold_cnt <> 1 then
  raise exception 'full cancellation refund did not create an active payment hold';
 end if;

 -- 3. Verify spry_order_notices insert works
 insert into public.spry_order_notices(
  order_id, client_id, notice_kind, subject, body, new_target_date, resend_email_id
 ) values (
  o, w, 'blueprint_delay_update',
  'Update on your SPRY AI Blueprint target window',
  'We are taking extra care with your Blueprint review and now target delivery by the updated date noted.',
  current_date + 2,
  'em_smoke_' || replace(o::text, '-', '')
 );
end $$;
rollback;
