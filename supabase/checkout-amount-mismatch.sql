-- A live Blueprint payment whose amount is not the amount its order shows is never dropped.
-- It is recorded once per Stripe session (the founder notice trigger on exceptions fires once), and a pending order
-- takes the price, code and session that were actually paid, so the normal payment function can apply it.
-- Additive and safe to run again. The webhook calls this only when the two amounts differ.
begin;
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
  insert into public.spry_payment_exceptions(event_id, event_type, provider_object, payment_intent, order_id, note)
  values ('evt_' || pg_catalog.md5(p_session), 'checkout.amount_mismatch', p_session, p_intent, o.id,
    'paid ' || p_amount || ' cents; order showed ' || o.amount || ' cents; '
    || case when v_settle then 'order went ahead at the amount paid' else 'order not changed, needs a person' end)
  on conflict (event_id) do nothing;
  if not v_settle then return 'recorded'; end if;
  -- The paid session is now this order's session. An unfinished replacement link can no longer be bound.
  if not exists(select 1 from public.spry_checkout_rotations where next_session = p_session) then
    update public.spry_checkout_rotations set next_session = p_session, bound_at = now()
    where order_id = o.id and next_session is null and previous_session <> p_session;
  end if;
  update public.spry_orders
  set amount = p_amount, referral_code = v_code, referral_code_id = v_referral, stripe_session = p_session
  where id = o.id;
  return 'settled';
end $$;
revoke all on function public.spry_settle_checkout_amount(uuid, text, integer, text, text) from public, anon, authenticated;
grant execute on function public.spry_settle_checkout_amount(uuid, text, integer, text, text) to service_role;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
insert into public.spry_schema_version(migration) values('checkout-amount-mismatch') on conflict do nothing;
commit;
