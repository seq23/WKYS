-- Rollback-only PostgreSQL regression for post-purchase-drip-referral.sql. No email is sent.
begin;
do $$
declare
  c_ref uuid;
  c_friend uuid;
  w_ref uuid;
  o_ref uuid;
  o_friend uuid;
  ref_id uuid;
  rec_hash text := repeat('a', 64);
  ok boolean;
begin
  -- 1. Referral codes table exists, RLS enabled, anon/authenticated have no privileges.
  if to_regclass('public.spry_referral_codes') is null then
    raise exception 'spry_referral_codes table missing';
  end if;
  if not exists(select 1 from pg_class where oid = 'public.spry_referral_codes'::regclass and relrowsecurity) then
    raise exception 'spry_referral_codes RLS not enabled';
  end if;
  if has_table_privilege('anon', 'public.spry_referral_codes', 'SELECT')
     or has_table_privilege('authenticated', 'public.spry_referral_codes', 'SELECT') then
    raise exception 'unsafe referral table privileges';
  end if;

  -- 2. All 6 post-purchase templates enabled, transactional, and never mention revision.
  if (select count(*) from public.spry_campaign_templates
      where kind in ('assessment_welcome','intake_reminder','intake_received','blueprint_in_review','blueprint_ready','blueprint_momentum_check')
        and enabled and not marketing) <> 6 then
    raise exception 'missing or disabled post-purchase drip templates';
  end if;
  if exists(select 1 from public.spry_campaign_templates
      where kind in ('assessment_welcome','intake_reminder','intake_received','blueprint_in_review','blueprint_ready','blueprint_momentum_check')
        and (subject ~* 'revision' or body ~* 'revision')) then
    raise exception 'post-purchase email template mentions revision';
  end if;

  -- 3. Referral code binding blocks self-referral and applies $100 off ($1400) for a friend.
  update public.spry_launch_settings set started_at = now() - interval '30 days' where id;
  insert into public.spry_clients(name, service_tier, phase) values('Ref Source', 'assessment', 'Assessment') returning id into w_ref;
  insert into public.spry_contacts(email, name, source, client_id, stage, invite_status)
    values('referrer-smoke@example.invalid', 'Ref Source', 'direct', w_ref, 'assessment_paid', 'sent') returning id into c_ref;
  insert into public.spry_orders(contact_id, kind, amount, status, paid_at, checkout_recovery_hash)
    values(c_ref, 'assessment', 150000, 'paid', now() - interval '2 days', rec_hash) returning id into o_ref;

  insert into public.spry_referral_codes(source_order_id, source_contact_id, source_email, code, stripe_coupon_id, stripe_promo_id)
    values(o_ref, c_ref, 'referrer-smoke@example.invalid', 'SPRY-SMK123', 'co_smoke', 'promo_smoke')
    returning id into ref_id;

  -- Self-referral must fail (buyer email matches source_email on referral code).
  declare
    c_self uuid;
    o_self uuid;
    ref_self uuid;
  begin
    insert into public.spry_contacts(email, name, source, stage)
      values('self-ref-smoke@example.invalid', 'Self Buyer', 'direct', 'new_inquiry') returning id into c_self;
    insert into public.spry_orders(contact_id, kind, amount, status, checkout_recovery_hash)
      values(c_self, 'assessment', 150000, 'pending', rec_hash) returning id into o_self;
    update public.spry_referral_codes set source_email = 'self-ref-smoke@example.invalid' where id = ref_id;
    ok := public.spry_bind_referral_code(o_self, ref_id, 'SPRY-SMK123', rec_hash);
    if ok then raise exception 'self-referral was allowed'; end if;
    update public.spry_referral_codes set source_email = 'referrer-smoke@example.invalid' where id = ref_id;
  end;

  -- Friend referral must succeed and adjust amount to 140000.
  insert into public.spry_contacts(email, name, source, stage)
    values('friend-smoke@example.invalid', 'Friend Buyer', 'direct', 'new_inquiry') returning id into c_friend;
  insert into public.spry_orders(contact_id, kind, amount, status, checkout_recovery_hash)
    values(c_friend, 'assessment', 150000, 'pending', rec_hash) returning id into o_friend;
  ok := public.spry_bind_referral_code(o_friend, ref_id, 'SPRY-SMK123', rec_hash);
  if not ok then raise exception 'valid friend referral rejected'; end if;
  if not exists(select 1 from public.spry_orders where id = o_friend and amount = 140000 and referral_code = 'SPRY-SMK123' and referral_code_id = ref_id) then
    raise exception 'referral order amount not updated to 140000';
  end if;

  -- 4. Lifecycle eligibility view surfaces intake_reminder (12h), blueprint_in_review (24h), blueprint_momentum_check (5d).
  insert into public.spry_assessments(client_id, status, updated_at) values(w_ref, 'intake', now() - interval '2 days');
  if not exists(select 1 from public.spry_lifecycle_eligible where contact_id = c_ref and kind = 'intake_reminder') then
    raise exception 'intake_reminder not eligible after 12h';
  end if;

  update public.spry_assessments set status = 'review', updated_at = now() - interval '30 hours' where client_id = w_ref;
  if not exists(select 1 from public.spry_lifecycle_eligible where contact_id = c_ref and kind = 'blueprint_in_review') then
    raise exception 'blueprint_in_review not eligible after 24h';
  end if;

  if position('blueprint_momentum_check' in coalesce(pg_get_viewdef('public.spry_post_purchase_drip_eligible'::regclass), '')) = 0 then
    raise exception 'blueprint_momentum_check missing from spry_post_purchase_drip_eligible';
  end if;

  -- 5. Dynamic Transformation upgrade credit math (total always = $10,000):
  -- 5a. Paid $1,500 Blueprint -> $8,500 upgrade ACCEPTED.
  insert into public.spry_orders(contact_id, kind, amount, status, proposal_revision)
    values(c_ref, 'implementation', 850000, 'pending', 1);

  -- 5b. Paid $1,400 Blueprint ($100 peer referral) -> $8,500 REJECTED, $8,600 ACCEPTED.
  declare
    c_1400 uuid;
    o_1400 uuid;
    rejected boolean := false;
  begin
    insert into public.spry_contacts(email, name, source, stage)
      values('ref-upgrade-1400@example.invalid', 'Ref 1400', 'direct', 'assessment_paid') returning id into c_1400;
    insert into public.spry_orders(contact_id, kind, amount, status, paid_at)
      values(c_1400, 'assessment', 140000, 'paid', now()) returning id into o_1400;
    begin
      insert into public.spry_orders(contact_id, kind, amount, status, proposal_revision)
        values(c_1400, 'implementation', 850000, 'pending', 1);
    exception when raise_exception then
      if sqlerrm <> 'invalid discounted balance' then raise; end if;
      rejected := true;
    end;
    if not rejected then raise exception '$1,400 Blueprint accepted $8,500 upgrade balance'; end if;
    insert into public.spry_orders(contact_id, kind, amount, status, proposal_revision)
      values(c_1400, 'implementation', 860000, 'pending', 1);
  end;

  -- 5c. Paid $1,350 Blueprint (GIFT150) -> $8,500 REJECTED, $8,650 ACCEPTED.
  declare
    c_1350 uuid;
    o_1350 uuid;
    rejected boolean := false;
  begin
    insert into public.spry_contacts(email, name, source, stage)
      values('gift-upgrade-1350@example.invalid', 'Gift 1350', 'direct', 'assessment_paid') returning id into c_1350;
    insert into public.spry_orders(contact_id, kind, amount, status, paid_at, referral_code)
      values(c_1350, 'assessment', 135000, 'paid', now(), 'GIFT150') returning id into o_1350;
    begin
      insert into public.spry_orders(contact_id, kind, amount, status, proposal_revision)
        values(c_1350, 'implementation', 850000, 'pending', 1);
    exception when raise_exception then
      if sqlerrm <> 'invalid discounted balance' then raise; end if;
      rejected := true;
    end;
    if not rejected then raise exception '$1,350 Blueprint accepted $8,500 upgrade balance'; end if;
    insert into public.spry_orders(contact_id, kind, amount, status, proposal_revision)
      values(c_1350, 'implementation', 865000, 'pending', 1);
  end;

  -- 5d. TEST100 comped Blueprint -> credit REJECTED.
  declare
    c_comped uuid;
    rejected boolean := false;
  begin
    insert into public.spry_contacts(email, name, source, stage)
      values('comped-upgrade@example.invalid', 'Comped Buyer', 'direct', 'assessment_paid') returning id into c_comped;
    insert into public.spry_orders(contact_id, kind, amount, status, paid_at, comped_at, blueprint_test_promotion_id, stripe_session)
      values(c_comped, 'assessment', 150000, 'comped', null, now(), 'promo_test100smoke', 'cs_test_compedsmoke');
    begin
      insert into public.spry_orders(contact_id, kind, amount, status, proposal_revision)
        values(c_comped, 'implementation', 850000, 'pending', 1);
    exception when raise_exception then
      if sqlerrm <> 'eligible paid Blueprint required' then raise; end if;
      rejected := true;
    end;
    if not rejected then raise exception 'TEST100 comped Blueprint was allowed upgrade credit'; end if;
  end;
end $$;
rollback;
