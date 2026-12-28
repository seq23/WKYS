-- A live Blueprint payment whose amount is not the amount its order shows is never dropped.
-- It is recorded once per Stripe session (the founder notice trigger on exceptions fires once), and a pending order
-- takes the price, code and session that were actually paid, so the normal payment function can apply it.
-- Apply by hand AFTER post-purchase-drip-referral.sql and gift150-permanent.sql (both already live). Safe to run again.
-- Running post-purchase-drip-referral.sql again later would put the old order trigger back: run this file after it.
begin;
-- The order trigger, copied from post-purchase-drip-referral.sql. Two changes only, both marked in the body:
-- the settle function may set the paid amount, and a $1,350 price now needs the GIFT150 code in every case.
create or replace function public.spry_bind_blueprint_credit() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  credit public.spry_orders%rowtype;
  promo_discount_update boolean := false;
  settle_update boolean := false;
begin
  if tg_op = 'UPDATE' then
    if new.p4_partnership_request_id is distinct from old.p4_partnership_request_id then
      raise exception 'immutable Partnership request binding';
    end if;
  end if;
  if new.p4_partnership_request_id is not null then
    if tg_op = 'UPDATE' then
      if new.id is distinct from old.id or new.kind is distinct from old.kind or new.contact_id is distinct from old.contact_id or new.amount is distinct from old.amount or new.proposal_revision is distinct from old.proposal_revision or new.blueprint_credit_order_id is distinct from old.blueprint_credit_order_id or new.provider_canceled_at is distinct from old.provider_canceled_at or new.blueprint_test_promotion_id is distinct from old.blueprint_test_promotion_id then
        raise exception 'Immutable Partnership order';
      end if;
      if old.status = 'paid' then
        if new.status is distinct from old.status or new.stripe_session is distinct from old.stripe_session or new.stripe_payment_intent is distinct from old.stripe_payment_intent or new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at or new.paid_at is distinct from old.paid_at then
          raise exception 'Immutable paid Partnership';
        end if;
        return new;
      end if;
      if old.status <> 'pending' or new.status not in ('pending', 'paid') or (old.signed_checkout_attempt_at is not null and new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at) or (old.stripe_session is not null and new.stripe_session is distinct from old.stripe_session) then
        raise exception 'Partnership requires reconciliation';
      end if;
      if new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at or new.stripe_session is distinct from old.stripe_session then
        if new.amount > 99999999 or not exists(select 1 from public.spry_commercial_settings where id and p4_partnership_checkout_enabled and checkout_terms_required) or not public.spry_p4_partnership_signature_ready(old.id) or new.signed_checkout_attempt_at is null or (new.stripe_session is not null and (old.signed_checkout_attempt_at is null or new.stripe_session !~ '^cs_live_[A-Za-z0-9]+$')) or not exists(select 1 from public.spry_contacts c join public.spry_corporate_requests r on r.id = old.p4_partnership_request_id where c.id = old.contact_id and c.client_id is null and c.stage <> 'closed' and (old.signed_checkout_attempt_at is not null or (r.p4_quote->>'valid_until')::date >= (now() at time zone 'UTC')::date)) then
          raise exception 'Partnership signed checkout required';
        end if;
      end if;
      if new.status = 'paid' then
        if old.stripe_session is null or old.signed_checkout_attempt_at is null or new.paid_at is null or new.stripe_payment_intent is null or new.stripe_payment_intent !~ '^pi_[A-Za-z0-9]+$' or not public.spry_p4_partnership_signature_ready(old.id) or not exists(select 1 from public.spry_contacts c join public.spry_clients w on w.id = c.client_id and w.service_tier = 'implementation' join public.spry_corporate_requests r on r.id = old.p4_partnership_request_id join public.spry_memberships m on m.client_id = w.id and m.user_id = r.user_id where c.id = old.contact_id and c.stage = 'implementation') then
          raise exception 'Atomic Partnership activation required';
        end if;
      elsif new.paid_at is not null or new.stripe_payment_intent is not null then
        raise exception 'Pending Partnership cannot record payment';
      end if;
      return new;
    end if;
    if new.kind <> 'implementation' or new.status <> 'pending' or new.amount not between 2500000 and 1000000000 or new.blueprint_credit_order_id is not null or new.stripe_session is not null or new.stripe_payment_intent is not null or new.signed_checkout_attempt_at is not null or new.provider_canceled_at is not null or new.paid_at is not null then
      raise exception 'invalid pending Partnership order';
    end if;
    perform 1 from public.spry_contacts where id = new.contact_id for update;
    if exists(select 1 from public.spry_orders where contact_id = new.contact_id) or not exists(select 1 from public.spry_corporate_requests r join public.spry_contacts c on c.id = new.contact_id and c.email = r.email where spry_private.p4_verified_account(r.user_id, r.email) and r.id = new.p4_partnership_request_id and r.offer = 'partnership' and r.purchase_role = 'authorized_signer' and r.p4_quote_state = 'agreement_requested' and r.p4_quote_hash = encode(sha256(convert_to(r.p4_quote::text, 'UTF8')), 'hex') and r.revision = new.proposal_revision and (r.p4_quote->>'amount_cents')::bigint = new.amount and (r.p4_quote->>'valid_until')::date >= (now() at time zone 'UTC')::date and c.client_id is null and c.stage <> 'closed') then
      raise exception 'Current independent Partnership proposal required';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    promo_discount_update := (
      old.kind = 'assessment'
      and old.status = 'pending'
      and old.stripe_session is null
      and old.blueprint_test_promotion_id is null
      and old.amount = 150000
      and (
        (new.referral_code_id is not null and new.amount = 140000)
        or (new.referral_code = 'GIFT150' and new.amount = 135000)
      )
    );
    -- The one other way an amount may change: spry_settle_checkout_amount, for the session it names in this
    -- transaction, on a pending Blueprint order, after it has written the payment record below.
    settle_update := coalesce(new.stripe_session = current_setting('spry.settle_session', true), false)
      and old.kind = 'assessment' and new.kind = 'assessment'
      and old.status = 'pending' and new.status = 'pending'
      and old.blueprint_test_promotion_id is null and new.blueprint_test_promotion_id is null
      and new.amount in (135000, 140000, 150000)
      and exists(select 1 from public.spry_payment_exceptions e
        where e.order_id = old.id and e.provider_object = new.stripe_session
          and e.event_type = 'checkout.amount_mismatch');
    if new.blueprint_credit_order_id is distinct from old.blueprint_credit_order_id
       or new.kind is distinct from old.kind or new.contact_id is distinct from old.contact_id
       or (new.amount is distinct from old.amount and not coalesce(promo_discount_update, false) and not settle_update)
       or new.proposal_revision is distinct from old.proposal_revision
       or new.id is distinct from old.id then
      raise exception 'immutable order identity, amount, scope or credit';
    end if;
    if new.provider_canceled_at is distinct from old.provider_canceled_at and not (old.status = 'pending' and new.status = 'canceled' and old.provider_canceled_at is null and new.provider_canceled_at is not null and exists(select 1 from public.spry_implementation_cancellations r where r.order_id = old.id and r.created_at = new.provider_canceled_at)) then
      raise exception 'immutable cancellation marker';
    end if;
    if old.status = 'canceled' then raise exception 'canceled order is terminal'; end if;
    if old.signed_checkout_attempt_at is not null and new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at then
      raise exception 'checkout attempt is immutable';
    end if;
    if new.status = 'canceled' then
      if new.provider_canceled_at is not null then
        if old.status <> 'pending' or old.paid_at is not null or old.stripe_payment_intent is not null or new.stripe_session is distinct from old.stripe_session or new.stripe_payment_intent is distinct from old.stripe_payment_intent or new.paid_at is distinct from old.paid_at or new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at then
          raise exception 'invalid reconciled cancellation';
        end if;
        return new;
      end if;
      if not public.spry_unattempted_implementation(old.id) or new.stripe_session is not null
         or new.stripe_payment_intent is not null or new.signed_checkout_attempt_at is not null or new.paid_at is not null then
        raise exception 'attempted order requires provider reconciliation';
      end if;
      return new;
    end if;
    if new.kind <> 'implementation' or not ((new.status = 'paid' and old.status is distinct from 'paid')
       or (new.stripe_session is not null and new.stripe_session is distinct from old.stripe_session)
       or (new.signed_checkout_attempt_at is not null and old.signed_checkout_attempt_at is null)) then
      return new;
    end if;
  elsif new.provider_canceled_at is not null then
    raise exception 'cancellation marker cannot be inserted';
  elsif new.kind <> 'implementation' then
    perform 1 from public.spry_contacts where id = new.contact_id for update;
    if exists(select 1 from public.spry_orders where contact_id = new.contact_id and kind = 'implementation' and (amount = 1000000 or p4_partnership_request_id is not null) and status in ('pending', 'paid')) then
      raise exception 'direct order requires concierge review';
    end if;
    if new.blueprint_credit_order_id is not null or new.status = 'canceled' then
      raise exception 'invalid credit order';
    end if;
    return new;
  else
    if new.status <> 'pending' or new.stripe_session is not null or new.stripe_payment_intent is not null
       or new.signed_checkout_attempt_at is not null or new.paid_at is not null then
      raise exception 'implementation must begin pending';
    end if;
    perform 1 from public.spry_contacts where id = new.contact_id for update;
    if exists(select 1 from public.spry_orders where contact_id = new.contact_id and kind = 'implementation' and status <> 'canceled') then
      raise exception 'prior implementation requires credit reconciliation';
    end if;
    if new.amount = 1000000 then
      if new.blueprint_credit_order_id is not null or not exists(select 1 from public.spry_direct_transformations d join public.spry_contacts c on c.id = d.contact_id join auth.users u on u.id = d.owner_id where d.contact_id = new.contact_id and d.approved_at is not null and d.revision = new.proposal_revision and c.client_id is null and lower(u.email) = c.email and u.email_confirmed_at is not null) or exists(select 1 from public.spry_orders where contact_id = new.contact_id) then
        raise exception 'independent approved scope required';
      end if;
      return new;
    end if;
    select * into credit
      from public.spry_orders
      where contact_id = new.contact_id
        and kind = 'assessment'
        and status = 'paid'
        and blueprint_test_promotion_id is null
        and amount in (135000, 140000, 150000)
      order by paid_at desc, id desc
      limit 1
      for update;
    if not found then raise exception 'eligible paid Blueprint required'; end if;
    if new.blueprint_credit_order_id is not null and new.blueprint_credit_order_id <> credit.id then
      raise exception 'credit mismatch';
    end if;
    new.blueprint_credit_order_id := credit.id;
  end if;
  if new.amount = 1000000 then
    if new.blueprint_credit_order_id is not null or not public.spry_implementation_signature_ready(new.id) then
      raise exception 'direct signature or credit mismatch';
    end if;
    return new;
  end if;
  select * into credit
    from public.spry_orders
    where id = new.blueprint_credit_order_id
      and contact_id = new.contact_id
      and kind = 'assessment'
      and status = 'paid'
      and blueprint_test_promotion_id is null
      and amount in (135000, 140000, 150000)
    for update;
  if not found then raise exception 'credit no longer eligible'; end if;
  if new.amount <> (1000000 - credit.amount) then
    raise exception 'invalid discounted balance';
  end if;
  if exists(select 1 from public.spry_financial_observations f where f.order_id = credit.id and
    (f.collected_cents - greatest(0, f.refunded_cents - spry_private.goodwill_refunded_cents(credit.id)) < credit.amount
      or f.dispute_state not in ('none', 'won'))) then
    raise exception 'credit refund or dispute requires reconciliation';
  end if;
  return new;
end $$;
create or replace function public.spry_settle_checkout_amount(
  p_order uuid,
  p_session text,
  p_amount integer,
  p_code text,
  p_intent text
) returns text language plpgsql security invoker set search_path='' as $$
declare
  o public.spry_orders%rowtype;
  v_code text := nullif(upper(btrim(coalesce(p_code, ''))), '');
  v_referral uuid;
  v_known boolean;
  v_settle boolean;
  v_note text;
begin
  if p_session is null or p_session !~ '^cs_live_[A-Za-z0-9]+$' or p_amount is null or p_amount < 0 then
    raise exception 'invalid settlement';
  end if;
  select * into o from public.spry_orders where id = p_order for update;
  if not found then raise exception 'unknown order'; end if;
  if v_code like 'SPRY-%' then
    select id into v_referral from public.spry_referral_codes where code = v_code;
  end if;
  v_known := (v_code is null and p_amount = 150000)
    or (v_code = 'GIFT150' and p_amount = 135000)
    or (v_code = 'CHARLESTON100' and p_amount = 140000)
    or (v_referral is not null and p_amount = 140000);
  if o.kind = 'assessment' and o.status = 'pending' and o.amount = p_amount and o.stripe_session = p_session then
    return 'matched';
  end if;
  -- A link that was already replaced never takes the order back: it is recorded for a person.
  v_settle := v_known and o.kind = 'assessment' and o.status = 'pending' and o.blueprint_test_promotion_id is null
    and not exists(select 1 from public.spry_checkout_rotations where order_id = o.id and previous_session = p_session);
  -- The id is made from the session, never the Stripe event, so a replay or a second event adds nothing.
  v_note := 'paid ' || p_amount || ' cents; order showed ' || o.amount || ' cents; ';
  if v_settle then
    -- The record and the order change succeed together or not at all. If the database refuses the change (a rule
    -- on the order), the money is still recorded below. Anything else (a lock, an outage) is thrown, so Stripe retries.
    begin
      insert into public.spry_payment_exceptions(event_id, event_type, provider_object, payment_intent, order_id, note)
      values ('evt_' || pg_catalog.md5(p_session), 'checkout.amount_mismatch', p_session, p_intent, o.id,
        v_note || 'order went ahead at the amount paid')
      on conflict (event_id) do nothing;
      -- The paid session is now this order's session. An unfinished replacement link can no longer be bound.
      if not exists(select 1 from public.spry_checkout_rotations where next_session = p_session) then
        update public.spry_checkout_rotations set next_session = p_session, bound_at = now()
        where order_id = o.id and next_session is null and previous_session <> p_session;
      end if;
      perform pg_catalog.set_config('spry.settle_session', p_session, true);
      update public.spry_orders
      set amount = p_amount, referral_code = v_code, referral_code_id = v_referral, stripe_session = p_session
      where id = o.id;
      perform pg_catalog.set_config('spry.settle_session', '', true);
      return 'settled';
    exception when raise_exception or check_violation or unique_violation or foreign_key_violation then
      null;
    end;
  end if;
  insert into public.spry_payment_exceptions(event_id, event_type, provider_object, payment_intent, order_id, note)
  values ('evt_' || pg_catalog.md5(p_session), 'checkout.amount_mismatch', p_session, p_intent, o.id,
    v_note || 'order not changed, needs a person')
  on conflict (event_id) do nothing;
  return 'recorded';
end $$;
revoke all on function public.spry_settle_checkout_amount(uuid, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.spry_settle_checkout_amount(uuid, text, integer, text, text) to service_role;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
insert into public.spry_schema_version(migration) values('checkout-amount-mismatch') on conflict do nothing;
commit;
