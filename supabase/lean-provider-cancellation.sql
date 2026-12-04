-- B6.1: founder-confirmed cancellation of provider-attempted implementation orders.
-- Never releases credit, refunds money or grants/revokes workspace access.
begin;
lock table public.spry_orders in share row exclusive mode;
alter table public.spry_orders add column provider_canceled_at timestamptz;
create table public.spry_implementation_cancellations (
 order_id uuid primary key references public.spry_orders(id),
 actor uuid not null, signature_id uuid not null references public.spry_external_signatures(id),
 signature_state text not null check(signature_state in ('completed','expired','canceled')),
 stripe_session text, payment_event_version bigint not null check(payment_event_version>=0),
 provider_state text not null check(provider_state in ('never_attempted','expired_unpaid_no_intent')),
 check((stripe_session is null and provider_state='never_attempted') or (stripe_session is not null and provider_state='expired_unpaid_no_intent')),
 contract_disposition_reference text not null check(length(btrim(contract_disposition_reference)) between 20 and 500),
 created_at timestamptz not null default now()
);
alter table public.spry_implementation_cancellations enable row level security;
revoke all on public.spry_implementation_cancellations from public,anon,authenticated,service_role;
grant select,insert on public.spry_implementation_cancellations to service_role;
-- A provider-attempted cancellation retains its original credit reservation.
-- Existing safe never-attempted cancellations retain their original behavior.
drop index public.spry_one_blueprint_credit;
create unique index spry_one_blueprint_credit on public.spry_orders(blueprint_credit_order_id)
 where blueprint_credit_order_id is not null and (status<>'canceled' or provider_canceled_at is not null);
create or replace function public.spry_bind_blueprint_credit() returns trigger
language plpgsql security invoker set search_path='' as $$
declare credit public.spry_orders%rowtype;
begin
 if tg_op='UPDATE' then
  if new.blueprint_credit_order_id is distinct from old.blueprint_credit_order_id
     or new.kind is distinct from old.kind or new.contact_id is distinct from old.contact_id
     or new.amount is distinct from old.amount or new.proposal_revision is distinct from old.proposal_revision
     or new.id is distinct from old.id then raise exception 'immutable order identity, amount, scope or credit'; end if;
  if new.provider_canceled_at is distinct from old.provider_canceled_at and not (old.status='pending' and new.status='canceled' and old.provider_canceled_at is null and new.provider_canceled_at is not null and exists(select 1 from public.spry_implementation_cancellations r where r.order_id=old.id and r.created_at=new.provider_canceled_at)) then raise exception 'immutable cancellation marker'; end if;
  if old.status='canceled' then raise exception 'canceled order is terminal'; end if;
  if old.signed_checkout_attempt_at is not null and new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at then
    raise exception 'checkout attempt is immutable';
  end if;
  if new.status='canceled' then
   if new.provider_canceled_at is not null then
    if old.status<>'pending' or old.paid_at is not null or old.stripe_payment_intent is not null or new.stripe_session is distinct from old.stripe_session or new.stripe_payment_intent is distinct from old.stripe_payment_intent or new.paid_at is distinct from old.paid_at or new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at then raise exception 'invalid reconciled cancellation'; end if;
    return new;
   end if;
   if not public.spry_unattempted_implementation(old.id) or new.stripe_session is not null
     or new.stripe_payment_intent is not null or new.signed_checkout_attempt_at is not null or new.paid_at is not null then
      raise exception 'attempted order requires provider reconciliation';
   end if;
   return new;
  end if;
  if new.kind<>'implementation' or not ((new.status='paid' and old.status is distinct from 'paid')
     or (new.stripe_session is not null and new.stripe_session is distinct from old.stripe_session)
     or (new.signed_checkout_attempt_at is not null and old.signed_checkout_attempt_at is null)) then return new; end if;
 elsif new.provider_canceled_at is not null then raise exception 'cancellation marker cannot be inserted';
 elsif new.kind<>'implementation' then
  perform 1 from public.spry_contacts where id=new.contact_id for update;
  if exists(select 1 from public.spry_orders where contact_id=new.contact_id and kind='implementation' and amount=1000000 and status in ('pending','paid')) then raise exception 'direct order requires concierge review'; end if;
  if new.blueprint_credit_order_id is not null or new.status='canceled' then raise exception 'invalid credit order'; end if;
  return new;
 else
  if new.status<>'pending' or new.stripe_session is not null or new.stripe_payment_intent is not null
    or new.signed_checkout_attempt_at is not null or new.paid_at is not null then raise exception 'implementation must begin pending'; end if;
  perform 1 from public.spry_contacts where id=new.contact_id for update;
  if exists(select 1 from public.spry_orders where contact_id=new.contact_id and kind='implementation' and status<>'canceled') then
    raise exception 'prior implementation requires credit reconciliation';
  end if;
  if new.amount=1000000 then
   if new.blueprint_credit_order_id is not null or not exists(select 1 from public.spry_direct_transformations d join public.spry_contacts c on c.id=d.contact_id join auth.users u on u.id=d.owner_id where d.contact_id=new.contact_id and d.approved_at is not null and d.revision=new.proposal_revision and c.client_id is null and lower(u.email)=c.email and u.email_confirmed_at is not null) or exists(select 1 from public.spry_orders where contact_id=new.contact_id) then raise exception 'independent approved scope required'; end if;
   return new;
  end if;
  select * into credit from public.spry_orders where contact_id=new.contact_id and kind='assessment' and status='paid' and amount=150000 for update;
  if not found then raise exception 'eligible paid Blueprint required'; end if;
  if new.blueprint_credit_order_id is not null and new.blueprint_credit_order_id<>credit.id then raise exception 'credit mismatch'; end if;
  new.blueprint_credit_order_id:=credit.id;
 end if;
 if new.amount=1000000 then
  if new.blueprint_credit_order_id is not null or not public.spry_implementation_signature_ready(new.id) then raise exception 'direct signature or credit mismatch'; end if;
  return new;
 end if;
 if new.amount<>850000 then raise exception 'invalid discounted balance'; end if;
 select * into credit from public.spry_orders where id=new.blueprint_credit_order_id and contact_id=new.contact_id and kind='assessment' and status='paid' and amount=150000 for update;
 if not found then raise exception 'credit no longer eligible'; end if;
 if exists(select 1 from public.spry_financial_observations f where f.order_id=credit.id and
   (f.collected_cents-f.refunded_cents<credit.amount or f.dispute_state not in ('none','won'))) then
    raise exception 'credit refund or dispute requires reconciliation';
 end if;
 return new;
end $$;

-- The service caller authenticates founder MFA and reads exact Stripe evidence.
-- A founder's disposition reference is a recorded attestation, not legal verification.
create function public.spry_finalize_implementation_cancellation(p_order uuid,p_actor uuid,p_signature uuid,p_signature_state text,p_session text,p_event_version bigint,p_reference text,p_provider_state text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; s public.spry_external_signatures%rowtype; r public.spry_implementation_cancellations%rowtype; begin
 if p_actor is null or not exists(select 1 from public.spry_founders where user_id=p_actor) or not exists(select 1 from public.spry_commercial_settings where id and founder_mfa_required) then raise exception 'founder approval required'; end if;
 if p_reference is null or length(btrim(p_reference)) not between 20 and 500 then raise exception 'contract disposition reference required'; end if;
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.kind<>'implementation' or o.amount not in (850000,1000000) then raise exception 'implementation order unavailable'; end if;
 select * into r from public.spry_implementation_cancellations where order_id=o.id;
 if found then
  if o.status='canceled' and r.actor=p_actor and r.signature_id=p_signature and r.signature_state=p_signature_state and r.stripe_session is not distinct from p_session and r.contract_disposition_reference=btrim(p_reference) and r.provider_state=p_provider_state then return jsonb_build_object('state','canceled','order_canceled',true,'credit_released',false); end if;
  raise exception 'cancellation already recorded';
 end if;
 if o.status<>'pending' or o.paid_at is not null or o.stripe_payment_intent is not null or o.stripe_session is distinct from p_session or o.payment_event_version is distinct from p_event_version then raise exception 'order changed or payment requires reconciliation'; end if;
 if (o.amount=850000 and not exists(select 1 from public.spry_orders b where b.id=o.blueprint_credit_order_id and b.contact_id=o.contact_id and b.kind='assessment' and b.amount=150000)) or (o.amount=1000000 and o.blueprint_credit_order_id is not null) then raise exception 'historical credit requires reconciliation'; end if;
 if (o.signed_checkout_attempt_at is not null and o.stripe_session is null) or (o.stripe_session is not null and (o.signed_checkout_attempt_at is null or p_provider_state is distinct from 'expired_unpaid_no_intent')) or (o.stripe_session is null and p_provider_state is distinct from 'never_attempted') then raise exception 'checkout evidence incomplete'; end if;
 if exists(select 1 from public.spry_checkout_rotations where order_id=o.id) or exists(select 1 from public.spry_checkout_event_receipts where order_id=o.id) or exists(select 1 from public.spry_financial_observations where order_id=o.id) or exists(select 1 from public.spry_payment_exceptions e where e.order_id=o.id and (e.event_type<>'checkout.session.expired' or e.provider_object is distinct from o.stripe_session or e.payment_intent is not null)) or exists(select 1 from public.spry_checkout_exception_receipts r join public.spry_payment_exceptions e on e.event_id=r.event_id where r.supplied_order=o.id and (e.event_type<>'checkout.session.expired' or e.provider_object is distinct from o.stripe_session or e.payment_intent is not null)) then raise exception 'payment history requires reconciliation'; end if;
 select * into s from public.spry_external_signatures where order_id=o.id for update;
 if not found or s.id is distinct from p_signature or s.state is distinct from p_signature_state or s.state not in ('completed','expired','canceled') or s.contact_id is distinct from o.contact_id or s.kind<>'implementation' or s.provider_document_id is null or s.acceptance_id is null or s.source_sha256 is null or s.source_sha256 !~ '^[a-f0-9]{64}$' or s.verified_at is null or s.signing_url is not null or s.provider_snapshot->'test_mode' is distinct from 'false'::jsonb or s.provider_snapshot->>'id' is distinct from s.provider_document_id::text or s.provider_snapshot->'metadata'->>'wkys_order' is distinct from o.id::text or s.provider_snapshot->'metadata'->>'wkys_acceptance' is distinct from s.acceptance_id::text or s.provider_snapshot->'metadata'->>'wkys_source_sha256' is distinct from s.source_sha256 or (case when s.state='completed' then lower(s.provider_snapshot->>'status')='completed' when s.state='expired' then lower(s.provider_snapshot->>'status')='expired' else lower(s.provider_snapshot->>'status') in ('canceled','declined') end) is distinct from true then raise exception 'signature evidence incomplete'; end if;
 if not exists(select 1 from public.spry_agreement_acceptances a where a.id=s.acceptance_id and a.order_id=o.id and a.contact_id=o.contact_id and a.template_id=s.template_id and a.signer_email=s.signer_email) then raise exception 'agreement binding mismatch'; end if;
 insert into public.spry_implementation_cancellations(order_id,actor,signature_id,signature_state,stripe_session,payment_event_version,provider_state,contract_disposition_reference) values(o.id,p_actor,s.id,s.state,o.stripe_session,o.payment_event_version,p_provider_state,btrim(p_reference)) returning * into r;
 update public.spry_orders set status='canceled',provider_canceled_at=r.created_at where id=o.id;
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'implementation_provider_cancellation_finalized',o.id);
 return jsonb_build_object('state','canceled','order_canceled',true,'credit_released',false);
end $$;
revoke all on function public.spry_finalize_implementation_cancellation(uuid,uuid,uuid,text,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.spry_finalize_implementation_cancellation(uuid,uuid,uuid,text,text,bigint,text,text) to service_role;

create or replace function public.spry_guard_success_event_category() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.spry_payment_exceptions where event_id=new.event_id and event_type not in ('checkout.rotation_paid_hold','checkout.canceled_paid_hold')) then raise exception 'event category conflict'; end if;
 return new;
end $$;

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
 if o.kind='implementation' and o.status='canceled' then
  insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id)
  values(p_event,'checkout.canceled_paid_hold',p_session,p_intent,p_order) on conflict(event_id) do nothing;
  select * into e from public.spry_payment_exceptions where event_id=p_event;
  if e.event_type<>'checkout.canceled_paid_hold' or e.order_id is distinct from p_order or e.provider_object is distinct from p_session or e.payment_intent is distinct from p_intent then raise exception 'event conflict'; end if;
  result:=jsonb_build_object('state','held','reason','canceled_order');
  insert into public.spry_checkout_event_receipts(event_id,order_id,session_id,payment_intent,amount,result) values(p_event,p_order,p_session,p_intent,p_amount,result);
  return result;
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

create or replace function public.spry_review_payment_exception(p_event text,p_action text,p_note text,p_actor uuid) returns void language plpgsql security invoker set search_path='' as $$
declare e public.spry_payment_exceptions%rowtype; wid uuid; begin
 if p_action not in ('reviewed','suspended') or length(btrim(p_note))<5 then raise exception 'invalid review'; end if;
 select * into e from public.spry_payment_exceptions where event_id=p_event for update;
 if not found or e.state<>'open' then raise exception 'exception not open'; end if;
 if p_action='suspended' then
 if exists(select 1 from public.spry_orders where id=e.order_id and status='canceled') then raise exception 'canceled order cannot suspend another workspace'; end if;
 select c.client_id into wid from public.spry_contacts c join public.spry_orders o on o.contact_id=c.id where o.id=e.order_id;
 if wid is null then raise exception 'workspace not associated'; end if;
 update public.spry_clients set service_tier='suspended' where id=wid;
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'payment_exception_suspend',wid);
 end if;
 update public.spry_payment_exceptions set state=p_action,note=p_note,reviewed_at=now(),reviewer=p_actor where event_id=p_event;
end $$;

create or replace function public.spry_record_payment_hold_review(p_request uuid,p_event text,p_expected integer,p_outcome text,p_note text)
returns uuid language plpgsql security definer set search_path='' as $$
declare prior public.spry_payment_hold_reviews%rowtype; actor_id uuid:=auth.uid();
begin
 if public.spry_assessment_reconciliation_allowed() is distinct from true then raise exception 'unavailable'; end if;
 if p_request is null or p_expected is null or p_expected<0 or p_outcome is null or p_outcome not in ('reviewed','escalated','provider_evidence_recorded') or p_note is null or length(btrim(p_note)) not between 20 and 1000 then raise exception 'invalid review'; end if;
 perform 1 from public.spry_payment_exceptions where event_id=p_event and event_type in ('checkout.rotation_paid_hold','checkout.canceled_paid_hold') for update;
 if not found then raise exception 'hold unavailable'; end if;
 select * into prior from public.spry_payment_hold_reviews where request_id=p_request;
 if found then
  if prior.event_id=p_event and prior.actor=actor_id and prior.outcome=p_outcome and prior.note=btrim(p_note) then return p_request; end if;
  raise exception 'conflicting request';
 end if;
 if (select count(*) from public.spry_payment_hold_reviews where event_id=p_event)<>p_expected then raise exception 'stale review'; end if;
 insert into public.spry_payment_hold_reviews(request_id,event_id,actor,outcome,note) values(p_request,p_event,actor_id,p_outcome,btrim(p_note));
 return p_request;
end $$;

commit;
