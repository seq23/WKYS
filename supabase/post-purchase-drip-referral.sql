-- Post-purchase 6-email Resend drip + $100 off peer referral codes (approved 7 Dec 2026).
-- Additive migration: creates public.spry_referral_codes, adds referral columns to spry_orders,
-- updates the 6 post-purchase transactional templates (no mention of revision, no AI-disclosure),
-- adds spry_post_purchase_drip_eligible and extends spry_lifecycle_eligible preserving all prior branches.
begin;

create table if not exists public.spry_referral_codes (
  id uuid primary key default gen_random_uuid(),
  source_order_id uuid unique not null references public.spry_orders(id) on delete cascade,
  source_contact_id uuid not null references public.spry_contacts(id) on delete cascade,
  source_email text not null,
  code text unique not null check(code ~ '^SPRY-[A-Z0-9]{6}$'),
  stripe_coupon_id text,
  stripe_promo_id text,
  discount_cents integer not null default 10000 check(discount_cents = 10000),
  max_redemptions integer not null default 3 check(max_redemptions between 1 and 10),
  redemptions_used integer not null default 0 check(redemptions_used >= 0),
  expires_at timestamptz not null default (now() + interval '60 days'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.spry_referral_codes enable row level security;
revoke all on public.spry_referral_codes from public, anon, authenticated;
grant select, insert, update on public.spry_referral_codes to service_role;

alter table public.spry_orders add column if not exists referral_code_id uuid references public.spry_referral_codes(id);
alter table public.spry_orders add column if not exists referral_code text check(referral_code is null or referral_code ~ '^SPRY-[A-Z0-9]{6}$' or referral_code = 'GIFT150');

create or replace function public.spry_bind_referral_code(
  p_order uuid,
  p_referral_id uuid,
  p_code text,
  p_recovery_hash text
) returns boolean language plpgsql security invoker set search_path='' as $$
declare
  o public.spry_orders%rowtype;
  c public.spry_contacts%rowtype;
  r public.spry_referral_codes%rowtype;
begin
  select * into o from public.spry_orders where id = p_order for update;
  if not found or o.kind <> 'assessment' or o.status <> 'pending' or o.stripe_session is not null or o.blueprint_test_promotion_id is not null then
    return false;
  end if;
  if o.checkout_recovery_hash is distinct from p_recovery_hash then
    return false;
  end if;
  select * into c from public.spry_contacts where id = o.contact_id;
  if not found then
    return false;
  end if;
  select * into r from public.spry_referral_codes where id = p_referral_id and code = p_code for update;
  if not found or not r.active or r.expires_at <= now() or r.redemptions_used >= r.max_redemptions then
    return false;
  end if;
  if lower(btrim(r.source_email)) = lower(btrim(c.email)) then
    return false;
  end if;
  update public.spry_orders
    set referral_code_id = r.id,
        referral_code = r.code,
        amount = 150000 - r.discount_cents
    where id = o.id;
  return true;
end $$;

revoke all on function public.spry_bind_referral_code(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.spry_bind_referral_code(uuid, uuid, text, text) to service_role;

create or replace function public.spry_bind_public_promo_code(
  p_order uuid,
  p_code text,
  p_recovery_hash text
) returns boolean language plpgsql security invoker set search_path='' as $$
declare
  o public.spry_orders%rowtype;
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_amount integer;
begin
  if v_code = 'GIFT150' then
    if now() >= '2027-01-01T06:00:00Z'::timestamptz then
      return false;
    end if;
    v_amount := 135000;
  elsif v_code = 'CHARLESTON100' then
    v_amount := 140000;
  else
    return false;
  end if;
  select * into o from public.spry_orders where id = p_order for update;
  if not found or o.kind <> 'assessment' or o.status <> 'pending' or o.stripe_session is not null or o.blueprint_test_promotion_id is not null or o.referral_code_id is not null then
    return false;
  end if;
  if o.checkout_recovery_hash is distinct from p_recovery_hash then
    return false;
  end if;
  update public.spry_orders
    set referral_code = v_code,
        amount = v_amount
    where id = o.id;
  return true;
end $$;

revoke all on function public.spry_bind_public_promo_code(uuid, text, text) from public, anon, authenticated;
grant execute on function public.spry_bind_public_promo_code(uuid, text, text) to service_role;

-- Allow $1,400 paid Blueprint orders when bound to a verified $100 peer referral code,
-- or $1,350 paid Blueprint orders when bound to the public GIFT150 promo (before 2027-01-01T06:00:00Z),
-- while keeping exact $1,500 enforcement for all non-discounted Blueprint orders.
create or replace function public.spry_apply_p0_checkout_event(
  p_order uuid,
  p_session text,
  p_amount integer,
  p_email text,
  p_intent text,
  p_event text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  o public.spry_orders%rowtype;
  c public.spry_contacts%rowtype;
  was_pending boolean := false;
  res jsonb;
begin
  select * into o from public.spry_orders where id = p_order for update;
  if not found then raise exception 'unknown order'; end if;
  was_pending := (o.status = 'pending');
  if o.kind = 'assessment' then
    if not (
      (o.referral_code_id is null and o.referral_code is null and o.amount = 150000 and p_amount = 150000)
      or (o.referral_code_id is not null and o.amount = 140000 and p_amount = 140000)
      or (o.referral_code = 'CHARLESTON100' and o.amount = 140000 and p_amount = 140000)
      or (o.referral_code = 'GIFT150' and o.amount = 135000 and p_amount = 135000)
    ) or p_session is null or p_session !~ '^cs_live_[A-Za-z0-9]+$' then
      raise exception 'Blueprint payment mismatch';
    end if;
    if not exists(select 1 from public.spry_checkout_event_receipts where event_id = p_event) then
      select * into c from public.spry_contacts where id = o.contact_id for update;
      if not found or lower(p_email) is distinct from c.email then raise exception 'Blueprint purchaser mismatch'; end if;
      if o.status = 'pending' then
        if o.stripe_session is distinct from p_session and not exists(
          select 1 from public.spry_checkout_rotations r where r.order_id = o.id
            and (r.previous_session = p_session or r.next_session is null)
        ) then raise exception 'Blueprint checkout is not bound'; end if;
        if not exists(select 1 from public.spry_agreement_acceptances a
          join public.spry_agreement_templates t on t.id = a.template_id and t.kind = 'assessment'
          where a.order_id = o.id and a.contact_id = c.id and a.signer_email = c.email
          and length(btrim(t.counsel_reference)) between 8 and 200
          and t.body_hash = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(t.body, 'UTF8')), 'hex'))
        then raise exception 'Blueprint purchase agreement required'; end if;
        if c.stage = 'closed' then raise exception 'Blueprint contact unavailable'; end if;
      end if;
    end if;
  end if;
  res := public.spry_apply_checkout_event(p_order, p_session, p_amount, p_email, p_intent, p_event);
  if was_pending and o.referral_code_id is not null and (res->>'state') = 'applied' then
    update public.spry_referral_codes
      set redemptions_used = least(max_redemptions, redemptions_used + 1)
      where id = o.referral_code_id;
  end if;
  return res;
end $$;

revoke all on function public.spry_apply_p0_checkout_event(uuid, text, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.spry_apply_p0_checkout_event(uuid, text, integer, text, text, text) to service_role;

-- Dynamic Blueprint -> Transformation upgrade credit:
--   * $1,500 paid Blueprint -> $8,500 Transformation balance (total $10,000)
--   * $1,400 paid Blueprint ($100 peer referral) -> $8,600 Transformation balance (total $10,000)
--   * $1,350 paid Blueprint (GIFT150 10% off) -> $8,650 Transformation balance (total $10,000)
--   * TEST100 comped Blueprint -> never eligible for credit
create or replace function public.spry_upgrade_order(p_contact uuid, p_revision integer, p_actor uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
  c public.spry_contacts%rowtype;
  a public.spry_assessments%rowtype;
  paid_amount integer;
  oid uuid;
begin
  select * into c from public.spry_contacts where id = p_contact for update;
  select * into a from public.spry_assessments where client_id = c.client_id for update;
  if not found or a.revision <> p_revision or a.status <> 'published' or not a.proposal_approved then
    raise exception 'proposal changed';
  end if;
  select amount into paid_amount
    from public.spry_orders
    where contact_id = p_contact
      and kind = 'assessment'
      and status = 'paid'
      and blueprint_test_promotion_id is null
      and amount in (135000, 140000, 150000)
    order by paid_at desc, id desc
    limit 1;
  if not found then
    raise exception 'assessment not paid';
  end if;
  select id into oid from public.spry_orders where contact_id = p_contact and kind = 'implementation' and status = 'pending';
  if oid is null then
    insert into public.spry_orders(contact_id, kind, amount, proposal_revision)
      values(p_contact, 'implementation', 1000000 - paid_amount, p_revision)
      returning id into oid;
    insert into public.spry_funnel_audit(actor, action, target) values(p_actor, 'proposal_accepted', c.client_id);
  end if;
  return oid;
end $$;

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
            and left(b.stripe_session, 8) = 'cs_live_'
            and b.payment_event_version = b.payment_reconciled_version
            and bf.observed_at >= now() - interval '1 day'
            and bf.collected_cents = b.amount
            and greatest(0, bf.refunded_cents - spry_private.goodwill_refunded_cents(b.id)) = 0
            and bf.dispute_state in ('none', 'won')
        ))
      )
  );
$$;
revoke all on function spry_private.wl_p4_paid(uuid, uuid) from public, anon, authenticated, service_role;

create or replace function public.spry_implementation_signature_ready(p_order uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select case
    when exists(select 1 from public.spry_orders where id = p_order and p4_partnership_request_id is not null)
      then public.spry_p4_partnership_signature_ready(p_order)
    else exists(
      select 1
      from public.spry_orders o
      join public.spry_contacts c on c.id = o.contact_id
      left join public.spry_assessments a on a.client_id = c.client_id
      left join public.spry_direct_transformations d on d.contact_id = c.id
      join public.spry_agreement_acceptances x on x.order_id = o.id and x.contact_id = c.id
      join public.spry_agreement_templates t on t.id = x.template_id and t.kind = 'implementation'
      join public.spry_external_signatures s on s.order_id = o.id and s.contact_id = c.id and s.acceptance_id = x.id and s.template_id = t.id
      where o.id = p_order
        and o.kind = 'implementation'
        and s.kind = 'implementation'
        and (
          (o.amount in (850000, 860000, 865000) and a.status = 'published' and a.proposal_approved and a.revision = o.proposal_revision and a.proposal = x.proposal_snapshot)
          or (o.amount = 1000000 and o.blueprint_credit_order_id is null and d.approved_at is not null and d.owner_id = x.actor and d.revision = o.proposal_revision and d.scope::text = x.proposal_snapshot)
        )
        and x.signer_email = c.email
        and s.signer_email = x.signer_email
        and s.signer_name = x.signer_name
        and s.state = 'completed'
        and s.provider_document_id is not null
        and s.verified_at is not null
        and s.source_sha256 ~ '^[a-f0-9]{64}$'
        and s.archive_sha256 ~ '^[a-f0-9]{64}$'
        and s.archive_path = 'signwell/' || s.id::text || '/' || s.provider_document_id::text || '.pdf'
        and s.archive_bytes between 100 and 20000000
        and s.provider_snapshot->'test_mode'='false'::jsonb
        and s.provider_snapshot->>'id' = s.provider_document_id::text
        and lower(s.provider_snapshot->>'status') = 'completed'
        and s.provider_snapshot->'metadata'->>'wkys_order' = o.id::text
        and s.provider_snapshot->'metadata'->>'wkys_acceptance' = x.id::text
        and s.provider_snapshot->'metadata'->>'wkys_source_sha256' = s.source_sha256
        and (
          o.amount = 1000000
          or exists(
            select 1
            from public.spry_orders p
            where p.id = o.blueprint_credit_order_id
              and p.contact_id = o.contact_id
              and p.kind = 'assessment'
              and p.status = 'paid'
              and p.blueprint_test_promotion_id is null
              and p.amount in (135000, 140000, 150000)
              and o.amount = 1000000 - p.amount
              and not exists(
                select 1
                from public.spry_financial_observations f
                where f.order_id = p.id
                  and (f.collected_cents - greatest(0, f.refunded_cents - spry_private.goodwill_refunded_cents(p.id)) < p.amount
                    or f.dispute_state not in ('none', 'won'))
              )
          )
        )
    )
  end;
$$;

create or replace function public.spry_bind_blueprint_credit() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  credit public.spry_orders%rowtype;
  promo_discount_update boolean := false;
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
    if new.blueprint_credit_order_id is distinct from old.blueprint_credit_order_id
       or new.kind is distinct from old.kind or new.contact_id is distinct from old.contact_id
       or (new.amount is distinct from old.amount and not promo_discount_update)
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

-- Upsert all 6 post-purchase Blueprint transactional templates (marketing=false, enabled=true).
-- Strictly team voice ("our team" / "a senior member of our team"), zero mention of how Blueprints are made,
-- and zero mention of revisions anywhere in the email drip.
insert into public.spry_campaign_templates(kind, marketing, subject, body, enabled) values
(
  'assessment_welcome',
  false,
  'Payment received: your SPRY AI Blueprint has started',
  $t1$Thank you. Your payment for the SPRY AI Blueprint is confirmed.

What happens next
1. Open your private workspace at https://wekeepyouspry.com/client (a separate email titled "Your private We Keep You Spry workspace" carries your first sign-in link).
2. Complete your 5-step executive discovery interview inside the portal. Rough estimates are fine — never share passwords or confidential customer records.
3. We aim to have your Blueprint ready within 72 hours of receiving your intake answers; that is a target, not a guarantee. Every Blueprint is reviewed by a senior member of our team before it reaches you.

An eligible paid Blueprint fee may count toward a $10,000 SPRY AI Transformation if you choose to have our team build it with you.$t1$,
  true
),
(
  'intake_reminder',
  false,
  'Your private SPRY workspace is waiting',
  $t2$Your private workspace is ready whenever you have 15 minutes to complete your 5-step discovery interview.

Open your workspace at https://wekeepyouspry.com/client to pick up right where you left off. Alex is right inside the portal to interview you or help draft any answer, and rough estimates are completely fine.

As soon as you submit your intake answers, our team gets to work on your SPRY AI Blueprint, aiming to have it ready within 72 hours.$t2$,
  true
),
(
  'intake_received',
  false,
  'Intake received: our team has started your Blueprint',
  $t3$Thank you — our team has received your discovery interview answers, and we aim to have your Blueprint ready within 72 hours.

What our team is preparing for you
- Your personalized executive SPRY AI Blueprint PDF tailored to your workflows, tools, and economics
- Three prioritized quick wins you can put to work right away
- Your drag-and-drop AI setup file tailored to your tools and rules

Every Blueprint is reviewed by a senior member of our team before publication. We will email you the moment it is ready in your private workspace.$t3$,
  true
),
(
  'blueprint_in_review',
  false,
  'Update: a senior member of our team is reviewing your Blueprint',
  $t4$Quick progress update on your SPRY AI Blueprint: your intake has been analyzed, and a senior member of our team is reviewing your Blueprint now.

We check every recommendation, financial assumption, and workflow step against the goals and constraints you shared before publishing to your private workspace.

No action is needed from you right now — we will email you as soon as your finished Blueprint is live in your portal.$t4$,
  true
),
(
  'blueprint_ready',
  false,
  'Your SPRY AI Blueprint is ready in your private workspace',
  $t5$Your SPRY AI Blueprint is ready. A senior member of our team has reviewed it, and it is now waiting inside your private workspace.

What is waiting inside your secure portal
- Your personalized executive Blueprint PDF, tailored to your workflows, tools, and 30/60/90-day roadmap
- Your drag-and-drop AI setup file, ready for ChatGPT, Claude, or Gemini with your tools and guardrails built in

For your privacy, we do not attach your Blueprint to email. Sign in to your private workspace to read it and download your files.

{{REFERRAL_BLOCK}}$t5$,
  true
),
(
  'blueprint_momentum_check',
  false,
  'Quick check-in: have you tried Quick Win #1 yet?',
  $t6$Have you tried Quick Win #1 from your Blueprint yet?

Most clients see the fastest traction by putting that first quick win into motion this week before tackling the larger 30/60/90-day items.

If you would like our team to scope a done-for-you build, simply reply to this email — your paid Blueprint fee applies as a credit toward a $10,000 SPRY AI Transformation for eligible engagements.

{{REFERRAL_BLOCK}}$t6$,
  true
)
on conflict (kind) do update
  set marketing = excluded.marketing,
      subject = excluded.subject,
      body = excluded.body,
      enabled = excluded.enabled,
      updated_at = now();

-- New post-purchase drip eligibility view:
--   * intake_reminder: Hour +12 after assessment payment if intake is still open
--   * blueprint_in_review: Hour +24 after intake submit if still in submitted/review
--   * blueprint_momentum_check: Day +5 after Blueprint publish if not upgraded to implementation
create or replace view public.spry_post_purchase_drip_eligible with (security_invoker=true) as
with base as (
  select
    c.id as contact_id,
    c.client_id,
    c.stage,
    c.invite_status,
    c.service_email_opt_out,
    a.status as assessment_status,
    a.updated_at as assessment_updated,
    w.service_tier,
    p.suppressed_at,
    s.started_at,
    (select min(paid_at) from public.spry_orders o where o.contact_id = c.id and o.kind = 'assessment' and o.status = 'paid') as assessment_paid,
    (select min(paid_at) from public.spry_orders o where o.contact_id = c.id and o.kind = 'implementation' and o.status = 'paid') as implementation_paid,
    (select published_at from public.spry_assessment_publications x where x.client_id = c.client_id) as published_at
  from public.spry_contacts c
  left join public.spry_assessments a on a.client_id = c.client_id
  left join public.spry_clients w on w.id = c.client_id
  left join public.spry_marketing_preferences p on p.contact_id = c.id
  cross join public.spry_launch_settings s
  where s.id
    and c.stage <> 'closed'
    and not c.service_email_opt_out
    and p.suppressed_at is null
    and w.service_tier is distinct from 'suspended'
), candidates as (
  select b.contact_id, v.kind, v.key, v.due_at, b.started_at
  from base b
  cross join lateral (values
    (
      'intake_reminder',
      'once',
      case
        when b.assessment_paid is not null
          and b.service_tier = 'assessment'
          and b.invite_status = 'sent'
          and b.assessment_status = 'intake'
        then b.assessment_paid + interval '12 hours'
      end
    ),
    (
      'blueprint_in_review',
      'once',
      case
        when b.assessment_paid is not null
          and b.service_tier = 'assessment'
          and b.assessment_status in ('submitted', 'review')
        then b.assessment_updated + interval '24 hours'
      end
    ),
    (
      'blueprint_momentum_check',
      'once',
      case
        when b.assessment_paid is not null
          and b.service_tier = 'assessment'
          and b.assessment_status = 'published'
          and b.implementation_paid is null
          and b.published_at is not null
        then b.published_at + interval '5 days'
      end
    )
  ) v(kind, key, due_at)
)
select
  c.contact_id,
  c.kind,
  c.contact_id::text || ':' || c.kind || ':' || c.key as dedupe_key,
  c.due_at
from candidates c
join public.spry_campaign_templates t on t.kind = c.kind
where c.due_at is not null
  and c.due_at >= c.started_at
  and c.due_at <= now()
  and t.enabled
  and not t.marketing;

revoke all on public.spry_post_purchase_drip_eligible from public, anon, authenticated;
grant select on public.spry_post_purchase_drip_eligible to service_role;

-- Preserve every existing union branch and column signature of public.spry_lifecycle_eligible.
do $$
declare
  prior text;
begin
  prior := regexp_replace(pg_get_viewdef('public.spry_lifecycle_eligible'::regclass, true), ';[[:space:]]*$', '');
  if prior is null then
    raise exception 'Existing lifecycle eligibility view required';
  end if;
  if position('spry_post_purchase_drip_eligible' in prior) = 0 then
    execute 'create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as select e.* from (' || prior || ') e union all select * from public.spry_post_purchase_drip_eligible';
  end if;
end $$;

commit;
