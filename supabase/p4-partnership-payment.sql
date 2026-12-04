-- P4 negotiated Partnership payment and assignment. Default off; no provider requests.
begin;
alter table public.spry_commercial_settings add column p4_partnership_checkout_enabled boolean not null default false;
-- Narrow account predicate: service role need not read the Auth schema directly.
create function spry_private.p4_verified_account(p_user uuid,p_email text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_user and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and coalesce((to_jsonb(u)->>'is_anonymous')::boolean,false)=false and (p_email is null or lower(u.email)=p_email));
$$;
revoke all on function spry_private.p4_verified_account(uuid,text) from public,anon,authenticated;
grant execute on function spry_private.p4_verified_account(uuid,text) to service_role;
create function public.spry_p4_partnership_signature_ready(p_order uuid) returns boolean language sql stable security invoker set search_path='' as $$
 with exact_acceptance as materialized (select x.* from public.spry_agreement_acceptances x join public.spry_orders o on o.id=x.order_id where o.id=p_order and o.p4_partnership_request_id is not null)
 select exists(select 1 from public.spry_orders o join public.spry_corporate_requests r on r.id=o.p4_partnership_request_id join public.spry_contacts c on c.id=o.contact_id join exact_acceptance x on x.order_id=o.id and x.contact_id=c.id join public.spry_agreement_templates t on t.id=x.template_id and t.kind='private-engagement-sow' join public.spry_agreement_templates m on m.id=(x.proposal_snapshot::jsonb->>'msa_id')::uuid and m.kind='customer-msa' join public.spry_external_signatures s on s.order_id=o.id and s.contact_id=c.id and s.acceptance_id=x.id and s.template_id=t.id
 where o.id=p_order and o.kind='implementation' and o.amount between 2500000 and 1000000000 and o.blueprint_credit_order_id is null and o.blueprint_test_promotion_id is null
 and r.offer='partnership' and r.purchase_role='authorized_signer' and r.p4_quote_state='agreement_requested' and r.revision=o.proposal_revision and r.user_id=x.actor and r.email=c.email and spry_private.p4_verified_account(x.actor,c.email)
 and r.p4_quote_hash=encode(sha256(convert_to(r.p4_quote::text,'UTF8')),'hex') and x.proposal_snapshot::jsonb->>'quote_hash'=r.p4_quote_hash and x.proposal_snapshot::jsonb->>'request_id'=r.id::text and x.proposal_snapshot::jsonb->'scope'=r.p4_quote->'scope' and (r.p4_quote->>'amount_cents')::bigint=o.amount and (x.proposal_snapshot::jsonb->>'amount_cents')::bigint=o.amount and x.proposal_snapshot::jsonb->>'currency'='USD'
 and t.body_hash=encode(sha256(convert_to(t.body,'UTF8')),'hex') and m.body_hash=encode(sha256(convert_to(m.body,'UTF8')),'hex') and m.body_hash=x.proposal_snapshot::jsonb->>'msa_hash' and m.body=x.proposal_snapshot::jsonb->>'msa_body' and length(btrim(t.counsel_reference)) between 8 and 200 and length(btrim(m.counsel_reference)) between 8 and 200
 and x.signer_email=c.email and s.signer_email=x.signer_email and s.signer_name=x.signer_name and s.kind='implementation' and s.state='completed' and s.provider_document_id is not null and s.verified_at is not null and s.source_sha256 ~ '^[a-f0-9]{64}$' and s.archive_sha256 ~ '^[a-f0-9]{64}$' and s.archive_path='signwell/'||s.id::text||'/'||s.provider_document_id::text||'.pdf' and s.archive_bytes between 100 and 20000000 and s.provider_snapshot->'test_mode'='false'::jsonb and s.provider_snapshot->>'id'=s.provider_document_id::text and lower(s.provider_snapshot->>'status')='completed' and s.provider_snapshot->'metadata'->>'wkys_order'=o.id::text and s.provider_snapshot->'metadata'->>'wkys_acceptance'=x.id::text and s.provider_snapshot->'metadata'->>'wkys_source_sha256'=s.source_sha256);
$$;

create or replace function public.spry_implementation_signature_ready(p_order uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select case when exists(select 1 from public.spry_orders where id=p_order and p4_partnership_request_id is not null) then public.spry_p4_partnership_signature_ready(p_order) else exists(select 1 from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id left join public.spry_assessments a on a.client_id=c.client_id left join public.spry_direct_transformations d on d.contact_id=c.id join public.spry_agreement_acceptances x on x.order_id=o.id and x.contact_id=c.id join public.spry_agreement_templates t on t.id=x.template_id and t.kind='implementation' join public.spry_external_signatures s on s.order_id=o.id and s.contact_id=c.id and s.acceptance_id=x.id and s.template_id=t.id
 where o.id=p_order and o.kind='implementation' and s.kind='implementation' and ((o.amount=850000 and a.status='published' and a.proposal_approved and a.revision=o.proposal_revision and a.proposal=x.proposal_snapshot) or (o.amount=1000000 and o.blueprint_credit_order_id is null and d.approved_at is not null and d.owner_id=x.actor and d.revision=o.proposal_revision and d.scope::text=x.proposal_snapshot)) and x.signer_email=c.email and s.signer_email=x.signer_email and s.signer_name=x.signer_name and s.state='completed' and s.provider_document_id is not null and s.verified_at is not null and s.source_sha256 ~ '^[a-f0-9]{64}$' and s.archive_sha256 ~ '^[a-f0-9]{64}$' and s.archive_path='signwell/'||s.id::text||'/'||s.provider_document_id::text||'.pdf' and s.archive_bytes between 100 and 20000000 and s.provider_snapshot->'test_mode'='false'::jsonb and s.provider_snapshot->>'id'=s.provider_document_id::text and lower(s.provider_snapshot->>'status')='completed' and s.provider_snapshot->'metadata'->>'wkys_order'=o.id::text and s.provider_snapshot->'metadata'->>'wkys_acceptance'=x.id::text and s.provider_snapshot->'metadata'->>'wkys_source_sha256'=s.source_sha256 and (o.amount=1000000 or exists(select 1 from public.spry_orders p where p.id=o.blueprint_credit_order_id and p.contact_id=o.contact_id and p.kind='assessment' and p.status='paid' and p.amount=150000 and not exists(select 1 from public.spry_financial_observations f where f.order_id=p.id and (f.collected_cents-f.refunded_cents<p.amount or f.dispute_state not in ('none','won')))))) end;
$$;

create or replace function public.spry_prepare_signed_checkout(p_order uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.status<>'pending' or not public.spry_implementation_signature_ready(o.id) then raise exception 'signature required'; end if;
 if o.p4_partnership_request_id is not null then
  if o.amount>99999999 or not exists(select 1 from public.spry_commercial_settings where id and p4_partnership_checkout_enabled and checkout_terms_required) or not exists(select 1 from public.spry_contacts c join public.spry_corporate_requests r on r.id=o.p4_partnership_request_id where c.id=o.contact_id and c.client_id is null and c.stage<>'closed' and (o.signed_checkout_attempt_at is not null or (r.p4_quote->>'valid_until')::date>=(now() at time zone 'UTC')::date)) then raise exception 'Partnership checkout closed or expired';end if;
 elsif not ((o.amount=1000000 and exists(select 1 from public.spry_contacts c where c.id=o.contact_id and c.client_id is null)) or (o.amount=850000 and exists(select 1 from public.spry_contacts c join public.spry_clients w on w.id=c.client_id where c.id=o.contact_id and w.service_tier='assessment'))) then raise exception 'inactive assessment'; end if;
 if o.signed_checkout_attempt_at is null then update public.spry_orders set signed_checkout_attempt_at=now() where id=o.id returning * into o; end if;
 return to_jsonb(o);
end $$;

create or replace function public.spry_bind_blueprint_credit() returns trigger
language plpgsql security invoker set search_path='' as $$
declare credit public.spry_orders%rowtype;
begin
 if tg_op='UPDATE' then
  if new.p4_partnership_request_id is distinct from old.p4_partnership_request_id then raise exception 'immutable Partnership request binding';end if;
 end if;
 if new.p4_partnership_request_id is not null then
  if tg_op='UPDATE' then
   if new.id is distinct from old.id or new.kind is distinct from old.kind or new.contact_id is distinct from old.contact_id or new.amount is distinct from old.amount or new.proposal_revision is distinct from old.proposal_revision or new.blueprint_credit_order_id is distinct from old.blueprint_credit_order_id or new.provider_canceled_at is distinct from old.provider_canceled_at or new.blueprint_test_promotion_id is distinct from old.blueprint_test_promotion_id then raise exception 'Immutable Partnership order';end if;
   if old.status='paid' then
    if new.status is distinct from old.status or new.stripe_session is distinct from old.stripe_session or new.stripe_payment_intent is distinct from old.stripe_payment_intent or new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at or new.paid_at is distinct from old.paid_at then raise exception 'Immutable paid Partnership';end if;return new;
   end if;
   if old.status<>'pending' or new.status not in ('pending','paid') or (old.signed_checkout_attempt_at is not null and new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at) or (old.stripe_session is not null and new.stripe_session is distinct from old.stripe_session) then raise exception 'Partnership requires reconciliation';end if;
   if new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at or new.stripe_session is distinct from old.stripe_session then
    if new.amount>99999999 or not exists(select 1 from public.spry_commercial_settings where id and p4_partnership_checkout_enabled and checkout_terms_required) or not public.spry_p4_partnership_signature_ready(old.id) or new.signed_checkout_attempt_at is null or (new.stripe_session is not null and (old.signed_checkout_attempt_at is null or new.stripe_session !~ '^cs_live_[A-Za-z0-9]+$')) or not exists(select 1 from public.spry_contacts c join public.spry_corporate_requests r on r.id=old.p4_partnership_request_id where c.id=old.contact_id and c.client_id is null and c.stage<>'closed' and (old.signed_checkout_attempt_at is not null or (r.p4_quote->>'valid_until')::date>=(now() at time zone 'UTC')::date)) then raise exception 'Partnership signed checkout required';end if;
   end if;
   if new.status='paid' then
    if old.stripe_session is null or old.signed_checkout_attempt_at is null or new.paid_at is null or new.stripe_payment_intent is null or new.stripe_payment_intent !~ '^pi_[A-Za-z0-9]+$' or not public.spry_p4_partnership_signature_ready(old.id) or not exists(select 1 from public.spry_contacts c join public.spry_clients w on w.id=c.client_id and w.service_tier='implementation' join public.spry_corporate_requests r on r.id=old.p4_partnership_request_id join public.spry_memberships m on m.client_id=w.id and m.user_id=r.user_id where c.id=old.contact_id and c.stage='implementation') then raise exception 'Atomic Partnership activation required';end if;
   elsif new.paid_at is not null or new.stripe_payment_intent is not null then raise exception 'Pending Partnership cannot record payment';end if;
   return new;
  end if;
  if new.kind<>'implementation' or new.status<>'pending' or new.amount not between 2500000 and 1000000000 or new.blueprint_credit_order_id is not null or new.stripe_session is not null or new.stripe_payment_intent is not null or new.signed_checkout_attempt_at is not null or new.provider_canceled_at is not null or new.paid_at is not null then raise exception 'invalid pending Partnership order'; end if;
  perform 1 from public.spry_contacts where id=new.contact_id for update;
  if exists(select 1 from public.spry_orders where contact_id=new.contact_id) or not exists(select 1 from public.spry_corporate_requests r join public.spry_contacts c on c.id=new.contact_id and c.email=r.email where spry_private.p4_verified_account(r.user_id,r.email) and r.id=new.p4_partnership_request_id and r.offer='partnership' and r.purchase_role='authorized_signer' and r.p4_quote_state='agreement_requested' and r.p4_quote_hash=encode(sha256(convert_to(r.p4_quote::text,'UTF8')),'hex') and r.revision=new.proposal_revision and (r.p4_quote->>'amount_cents')::bigint=new.amount and (r.p4_quote->>'valid_until')::date>=(now() at time zone 'UTC')::date and c.client_id is null and c.stage<>'closed') then raise exception 'Current independent Partnership proposal required';end if;
  return new;
 end if;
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
  if exists(select 1 from public.spry_orders where contact_id=new.contact_id and kind='implementation' and (amount=1000000 or p4_partnership_request_id is not null) and status in ('pending','paid')) then raise exception 'direct order requires concierge review'; end if;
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

create or replace function public.spry_apply_payment(p_order uuid,p_session text,p_amount integer,p_email text) returns uuid language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; c public.spry_contacts%rowtype; wid uuid; d public.spry_direct_transformations%rowtype; begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.amount<>p_amount or o.status not in ('pending','paid') or (o.stripe_session is not null and o.stripe_session<>p_session) then raise exception 'payment mismatch'; end if;
 if o.p4_partnership_request_id is not null then raise exception 'Use verified Partnership payment receipt';end if;
 select * into c from public.spry_contacts where id=o.contact_id for update;
 if c.email<>lower(btrim(p_email)) then raise exception 'email mismatch'; end if;
 if o.status='paid' then return c.client_id; end if;
 wid:=c.client_id;
 if o.kind='assessment' then
  if wid is null then insert into public.spry_clients(name,service_tier,phase) values(c.name,'assessment','Assessment') returning id into wid; end if;
  insert into public.spry_assessments(client_id) values(wid) on conflict do nothing;
  update public.spry_contacts set client_id=wid,stage='assessment_paid',updated_at=now() where id=c.id;
 elsif o.kind='implementation' and o.amount=1000000 then
  if wid is not null or o.blueprint_credit_order_id is not null or o.signed_checkout_attempt_at is null or not public.spry_implementation_signature_ready(o.id) or p_session !~ '^cs_live_[A-Za-z0-9]+$' then raise exception 'direct payment mismatch'; end if;
  select * into d from public.spry_direct_transformations where contact_id=c.id and approved_at is not null and revision=o.proposal_revision;
  if not found then raise exception 'direct scope missing'; end if;
  insert into public.spry_clients(name,service_tier,phase,objectives,scope,next_step) values(c.name,'implementation','Implementation',coalesce(d.intake->>'goals',''),d.scope::text,'Coordinate kickoff with your SPRY concierge.') returning id into wid;
  insert into public.spry_memberships(client_id,user_id) values(wid,d.owner_id);
  update public.spry_contacts set client_id=wid,stage='implementation',updated_at=now() where id=c.id;
 else
  if wid is null or not exists(select 1 from public.spry_assessments where client_id=wid and proposal_approved and status='published' and revision=o.proposal_revision) then raise exception 'proposal missing'; end if;
  update public.spry_clients set service_tier='implementation',phase='Implementation' where id=wid and service_tier='assessment';
  if not found then raise exception 'invalid upgrade'; end if;
  update public.spry_contacts set stage='implementation',updated_at=now() where id=c.id;
 end if;
 update public.spry_orders set status='paid',stripe_session=p_session,paid_at=now() where id=o.id;
 insert into public.spry_funnel_audit(action,target) values('payment_'||o.kind,wid);
 return wid;
end $$;

create or replace function public.spry_apply_payment_v2(p_order uuid,p_session text,p_amount integer,p_email text,p_intent text) returns uuid language plpgsql security invoker set search_path='' as $$
declare wid uuid; o public.spry_orders; c public.spry_contacts; r public.spry_corporate_requests; begin
 if p_intent is null or p_intent !~ '^pi_[A-Za-z0-9]+$' then raise exception 'invalid payment intent'; end if;
 select * into o from public.spry_orders where id=p_order for update;
 if o.p4_partnership_request_id is not null then
  select * into c from public.spry_contacts where id=o.contact_id for update;
  select * into r from public.spry_corporate_requests where id=o.p4_partnership_request_id;
  if p_session is null or p_session !~ '^cs_live_[A-Za-z0-9]+$' or o.stripe_session is distinct from p_session or o.signed_checkout_attempt_at is null or o.amount is distinct from p_amount or c.email is distinct from lower(btrim(p_email)) or o.status not in ('pending','paid') then raise exception 'Partnership payment mismatch';end if;
  if o.status='paid' then if o.stripe_payment_intent is distinct from p_intent or c.client_id is null then raise exception 'Partnership receipt mismatch';end if;return c.client_id;end if;
  if c.client_id is not null or c.stage='closed' or not public.spry_p4_partnership_signature_ready(o.id) then raise exception 'Verified independent signed Partnership required';end if;
  insert into public.spry_clients(name,service_tier,phase,objectives,scope,next_step) values(c.name,'implementation','Implementation',r.objective,(r.p4_quote->'scope')::text,'Coordinate Partnership kickoff with your SPRY concierge.') returning id into wid;
  insert into public.spry_memberships(client_id,user_id) values(wid,r.user_id);
  update public.spry_contacts set client_id=wid,stage='implementation',updated_at=now() where id=c.id;
  update public.spry_orders set status='paid',stripe_payment_intent=p_intent,paid_at=now() where id=o.id;
  insert into public.spry_funnel_audit(action,target) values('payment_partnership',wid);
 else
  wid:=public.spry_apply_payment(p_order,p_session,p_amount,p_email);
 end if;
 update public.spry_orders set stripe_payment_intent=p_intent where id=p_order and (stripe_payment_intent is null or stripe_payment_intent=p_intent);
 if not found then raise exception 'payment intent mismatch'; end if;
 update public.spry_payment_exceptions set order_id=p_order where order_id is null and payment_intent=p_intent;
 return wid;
end $$;

create or replace function spry_private.wl_p4_paid(p_order uuid,p_client uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id join public.spry_clients w on w.id=c.client_id join public.spry_financial_observations f on f.order_id=o.id
 where o.id=p_order and w.id=p_client and w.service_tier='implementation' and c.stage<>'closed' and o.kind='implementation' and o.status='paid' and o.paid_at is not null and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null and (o.amount in (850000,1000000) or o.p4_partnership_request_id is not null) and o.payment_event_version=o.payment_reconciled_version and f.observed_at>=now()-interval '1 day' and f.collected_cents=o.amount and f.refunded_cents=0 and f.dispute_state in ('none','won') and public.spry_implementation_signature_ready(o.id) and not exists(select 1 from public.spry_payment_holds h where h.client_id=w.id and h.state<>'restored')
 and ((o.p4_partnership_request_id is not null and o.blueprint_credit_order_id is null and exists(select 1 from public.spry_commercial_settings where id and p4_partnership_checkout_enabled and p4_structured_packet_enabled)) or (o.amount=1000000 and o.blueprint_credit_order_id is null) or (o.amount=850000 and exists(select 1 from public.spry_orders b join public.spry_financial_observations bf on bf.order_id=b.id where b.id=o.blueprint_credit_order_id and b.contact_id=o.contact_id and b.kind='assessment' and b.status='paid' and b.amount=150000 and b.paid_at is not null and b.blueprint_test_promotion_id is null and left(b.stripe_session,8)='cs_live_' and b.payment_event_version=b.payment_reconciled_version and bf.observed_at>=now()-interval '1 day' and bf.collected_cents=b.amount and bf.refunded_cents=0 and bf.dispute_state in ('none','won')))));
$$;

create or replace function spry_private.wl_action_before_relay(p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare f boolean:=spry_private.wl_founder(); u uuid:=auth.uid(); p public.spry_wl_projects; c public.spry_wl_contracts; i public.spry_wl_items; v public.spry_wl_files; r public.spry_wl_publications; a uuid; x uuid; y uuid; out jsonb; k text; s text; ag public.spry_wl_agencies; gross bigint; other bigint; comp bigint; deposit bigint; mb integer; pv bigint; oid uuid; cid uuid; mode text; amount bigint; stage text; begin
 if u is null then raise exception 'Sign in required' using errcode='42501'; end if;
 if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>120000 then raise exception 'Invalid input'; end if;
 if p_action='list' then
 if f then return jsonb_build_object('agencies',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.spry_wl_agencies t),'members',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.spry_wl_members t),'projects',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.spry_wl_projects t),'contracts',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.spry_wl_contracts t),'items',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.spry_wl_items t),'files',(select coalesce(jsonb_agg(to_jsonb(t)-'object_path'),'[]') from public.spry_wl_files t),'publications',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.spry_wl_publications t),'acceptances',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from public.spry_wl_acceptances t),'economics',(select coalesce(jsonb_agg(jsonb_build_object('client_id',e.id,'gross_collected_cents',e.gross,'refund_observed_cents',e.refunds,'missing_observations',e.missing,'wholesale_commitments_cents',e.commitments,'approved_agency_costs_cents',e.approved,'recorded_agency_payments_cents',e.paid,'direct_expenses_paid_cents',e.expenses,'observed_contribution_cents',case when e.missing=0 then e.gross-e.refunds-e.paid-e.expenses else null end)), '[]') from (select c.id, (select coalesce(sum(o.collected_cents),0) from public.spry_contacts x join public.spry_orders z on z.contact_id=x.id join public.spry_financial_observations o on o.order_id=z.id where x.client_id=c.id) gross,(select coalesce(sum(o.refunded_cents),0) from public.spry_contacts x join public.spry_orders z on z.contact_id=x.id join public.spry_financial_observations o on o.order_id=z.id where x.client_id=c.id) refunds,(select count(*) from public.spry_contacts x join public.spry_orders z on z.contact_id=x.id left join public.spry_financial_observations o on o.order_id=z.id where x.client_id=c.id and z.paid_at is not null and (o.order_id is null or o.observed_at<now()-interval '1 day')) missing,(select coalesce(sum(p.wholesale_cents),0) from public.spry_wl_projects p where p.client_id=c.id and p.state in ('accepted','closed')) commitments,(select coalesce(sum(i.amount_cents),0) from public.spry_wl_items i join public.spry_wl_projects p on p.id=i.project_id where p.client_id=c.id and i.kind='invoice' and i.state in ('approved','paid')) approved,(select coalesce(sum(i.amount_cents),0) from public.spry_wl_items i join public.spry_wl_projects p on p.id=i.project_id where p.client_id=c.id and i.kind='invoice' and i.state='paid') paid,(select coalesce(sum(i.amount_cents),0) from public.spry_wl_items i join public.spry_wl_projects p on p.id=i.project_id where p.client_id=c.id and i.kind='expense' and i.state='paid') expenses from public.spry_clients c where exists(select 1 from public.spry_wl_projects p where p.client_id=c.id)) e),'settings',(select to_jsonb(t) from public.spry_wl_notify_settings t),'notifications',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select * from public.spry_wl_notifications order by created_at desc limit 100) t)); end if;
 return jsonb_build_object('agencies',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name)),'[]') from public.spry_wl_agencies t where spry_private.wl_agency(t.id)),'projects',(select coalesce(jsonb_agg(to_jsonb(t)-'client_id'-'implementation_order_id'-'p4_gross_cents'-'p4_other_cost_cents'-'p4_margin_bps'-'p4_policy_version'),'[]') from public.spry_wl_projects t where spry_private.wl_project(t.id)),'contracts',(select coalesce(jsonb_agg(to_jsonb(t)-'client_id'-'agency_id'),'[]') from public.spry_wl_contracts t where t.state='issued' and ((spry_private.wl_agency(t.agency_id,true) and (t.project_id is null or exists(select 1 from public.spry_wl_projects z where z.id=t.project_id and z.agency_id=t.agency_id and z.state in ('offered','accepted')))) or spry_private.wl_contract_customer(t.client_id))),'items',(select coalesce(jsonb_agg(to_jsonb(t)-'actor'-'p4_payment_reference'),'[]') from public.spry_wl_items t where spry_private.wl_project(t.project_id) and t.kind<>'expense'),'files',(select coalesce(jsonb_agg(to_jsonb(t)-'object_path'-'actor'),'[]') from public.spry_wl_files t where spry_private.wl_project(t.project_id) and exists(select 1 from public.spry_wl_members m join public.spry_wl_projects p on p.agency_id=m.agency_id where p.id=t.project_id and m.user_id=t.actor) and t.state not in ('uploading','removed')),'publications',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'state',t.state,'created_at',t.created_at)),'[]') from public.spry_wl_publications t where spry_private.wl_customer(t.client_id) and t.state<>'withdrawn'));
 end if;
 if p_action='agency_create' and f then insert into public.spry_wl_agencies(name) values(p_data->>'name') returning id into x;
 elsif p_action='member_set' and f then a:=(p_data->>'agency_id')::uuid; x:=(p_data->>'user_id')::uuid; if exists(select 1 from public.spry_founders where user_id=x) or exists(select 1 from public.spry_memberships where user_id=x) then raise exception 'Separate agency identity required'; end if; insert into public.spry_wl_members values(a,x,p_data->>'role',(p_data->>'active')::boolean) on conflict(agency_id,user_id) do update set role=excluded.role,active=excluded.active;
 elsif p_action='agency_terms' and f then
  x:=(p_data->>'agency_id')::uuid;
  update public.spry_wl_agencies set capabilities=coalesce(p_data->>'capabilities',''),compensation_mode=p_data->>'compensation_mode',compensation_value=(p_data->>'compensation_value')::bigint,deposit_bps=(p_data->>'deposit_bps')::integer where id=x and active;
  if not found then raise exception 'Active partner required'; end if;
 elsif p_action='project_create' and f then
  cid:=(p_data->>'client_id')::uuid; oid:=(p_data->>'implementation_order_id')::uuid;
  select * into ag from public.spry_wl_agencies where id=(p_data->>'agency_id')::uuid and active for update;
  if ag.id is null or not spry_private.wl_p4_paid(oid,cid) then raise exception 'Active partner and reconciled signed live implementation required'; end if;
  select version,margin_bps into pv,mb from public.spry_blueprint_policy_versions order by version desc limit 1;
  select case when p4_partnership_request_id is not null then amount::bigint else 1000000 end into gross from public.spry_orders where id=oid; other:=(p_data->>'other_cost_cents')::bigint; mode:=coalesce(p_data->>'compensation_mode','default');
  if mode='default' then mode:=ag.compensation_mode; amount:=ag.compensation_value; else amount:=(p_data->>'compensation_value')::bigint; end if;
  if mode='percent' and amount between 0 and 10000 then comp:=round(gross::numeric*amount/10000)::bigint;
  elsif mode='fixed' and amount between 0 and gross then comp:=amount;
  else raise exception 'Set a fixed fee or percentage for this job'; end if;
  amount:=coalesce((p_data->>'deposit_bps')::integer,ag.deposit_bps);
  if comp is null or comp<=0 or amount not between 0 and 10000 or other is null or other<0 or other>gross or mb is null or (p_data->>'cost_reviewed')::boolean is not true or comp+other>floor(gross::numeric*(10000-mb)/10000) then raise exception 'Reviewed total costs must meet current margin policy'; end if;
  deposit:=round(comp::numeric*amount/10000)::bigint;
  insert into public.spry_wl_projects(client_id,agency_id,alias,brief,wholesale_cents,due,implementation_order_id,p4_gross_cents,p4_other_cost_cents,p4_margin_bps,p4_policy_version,p4_deposit_cents) values(cid,ag.id,p_data->>'alias',p_data->>'brief',comp,(p_data->>'due')::date,oid,gross,other,mb,pv,deposit) returning id into x;
 elsif p_action='project_state' and f then x:=(p_data->>'project_id')::uuid; s:=p_data->>'state'; select * into p from public.spry_wl_projects where id=x for update;
 if s='offered' and p.implementation_order_id is not null then
  if not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) or not exists(select 1 from public.spry_wl_contracts c0 where c0.project_id=p.id and c0.agency_id=p.agency_id and c0.kind='agency-work-order' and c0.state='issued' and strpos(c0.body,spry_private.wl_p4_terms(p))>0) or not exists(select 1 from public.spry_blueprint_policy_versions b where b.version=p.p4_policy_version and b.version=(select max(version) from public.spry_blueprint_policy_versions)) then raise exception 'Current payment, policy and exact issued work order required'; end if;
 end if; update public.spry_wl_projects set state=s where id=x and ((state='draft' and s='offered' and (p_data->>'masking_reviewed')::boolean is true) or (state in ('offered','accepted','declined') and s in ('closed','revoked'))); if not found then raise exception 'Invalid transition'; end if;
 elsif p_action='assign' then x:=(p_data->>'project_id')::uuid; select * into p from public.spry_wl_projects where id=x for update; y:=(p_data->>'user_id')::uuid; if not (f or (spry_private.wl_project(x) and spry_private.wl_agency(p.agency_id,true))) or not exists(select 1 from public.spry_wl_members where agency_id=p.agency_id and user_id=y and active) then raise exception 'Access denied' using errcode='42501'; end if; insert into public.spry_wl_assignments values(x,y,(p_data->>'active')::boolean) on conflict(project_id,user_id) do update set active=excluded.active;
 elsif p_action='contract_create' and f then a:=(p_data->>'agency_id')::uuid; y:=(p_data->>'client_id')::uuid; if p_data->>'project_id' is not null and not exists(select 1 from public.spry_wl_projects where id=(p_data->>'project_id')::uuid and ((a is not null and y is null and agency_id=a) or (y is not null and a is null and client_id=y))) then raise exception 'Contract scope mismatch'; end if; if (a is not null and p_data->>'kind' not like 'agency-%') or (y is not null and p_data->>'kind' like 'agency-%') then raise exception 'Contract audience mismatch'; end if; insert into public.spry_wl_contracts(project_id,agency_id,client_id,kind,version,title,body) values((p_data->>'project_id')::uuid,a,y,p_data->>'kind',(p_data->>'version')::int,p_data->>'title',case when p_data->>'kind'='agency-work-order' and exists(select 1 from public.spry_wl_projects z where z.id=(p_data->>'project_id')::uuid and z.implementation_order_id is not null) then (p_data->>'body')||E'\n\n'||(select spry_private.wl_p4_terms(z) from public.spry_wl_projects z where z.id=(p_data->>'project_id')::uuid) else p_data->>'body' end) returning id into x;
 elsif p_action='contract_issue' and f then x:=(p_data->>'id')::uuid; select * into c from public.spry_wl_contracts where id=x for update; if c.kind='agency-work-order' and exists(select 1 from public.spry_wl_projects z where z.id=c.project_id and z.implementation_order_id is not null and (z.state not in ('draft','offered') or strpos(c.body,spry_private.wl_p4_terms(z))=0)) then raise exception 'Frozen work order requires a reviewed new amendment'; end if; if c.state is distinct from 'draft' or exists(select 1 from public.spry_wl_contracts newer where newer.agency_id is not distinct from c.agency_id and newer.client_id is not distinct from c.client_id and newer.project_id is not distinct from c.project_id and newer.kind=c.kind and newer.version>c.version and newer.state in ('issued','superseded')) or c.body ~ '\{\{|\[REQUIRED' or (p_data->>'legal_reviewed')::boolean is not true then raise exception 'Legal review and resolved terms required'; end if; update public.spry_wl_contracts set state='superseded' where state='issued' and agency_id is not distinct from c.agency_id and client_id is not distinct from c.client_id and project_id is not distinct from c.project_id and kind=c.kind and version<c.version; update public.spry_wl_contracts set state='issued',issued_at=now() where id=x;
 elsif p_action='contract_accept' then x:=(p_data->>'id')::uuid; select * into c from public.spry_wl_contracts where id=x for update; if c.state is distinct from 'issued' or not ((spry_private.wl_agency(c.agency_id,true) and (c.project_id is null or exists(select 1 from public.spry_wl_projects z where z.id=c.project_id and z.state in ('offered','accepted') and z.agency_id=c.agency_id))) or spry_private.wl_contract_customer(c.client_id)) or (p_data->>'agree')::boolean is not true then raise exception 'Access denied' using errcode='42501'; end if; insert into public.spry_wl_acceptances(contract_id,user_id,signer) values(x,u,p_data->>'signer') on conflict do nothing;
 elsif p_action='work_response' then x:=(p_data->>'project_id')::uuid; select * into p from public.spry_wl_projects where id=x for update; if (p.implementation_order_id is not null and (not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) or not exists(select 1 from public.spry_blueprint_policy_versions b where b.version=p.p4_policy_version and b.version=(select max(version) from public.spry_blueprint_policy_versions)))) or not spry_private.wl_project(x) or not spry_private.wl_agency(p.agency_id,true) or p.state<>'offered' or p_data->>'state' not in ('accepted','declined') then raise exception 'Access denied' using errcode='42501'; end if; update public.spry_wl_projects set state=p_data->>'state' where id=x;
 elsif p_action='work_final_approve' and f then
  x:=(p_data->>'project_id')::uuid; select * into p from public.spry_wl_projects where id=x for update;
  if p.implementation_order_id is null or p.state<>'accepted' or p.p4_final_approved_at is not null or (p_data->>'quality_reviewed')::boolean is not true or not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) or not spry_private.wl_agreements(p.agency_id,p.id) or not exists(select 1 from public.spry_wl_files v0 where v0.project_id=x and v0.state='approved' and not exists(select 1 from public.spry_wl_files v1 where v1.prior_id=v0.id)) or exists(select 1 from public.spry_wl_files v0 where v0.project_id=x and v0.state in ('uploading','quarantine','revision') and not exists(select 1 from public.spry_wl_files v1 where v1.prior_id=v0.id)) then raise exception 'Current accepted work, payment and reviewed final versions required'; end if;
  update public.spry_wl_projects set p4_final_approved_at=now() where id=x;
 elsif p_action='item_create' then a:=(p_data->>'project_id')::uuid; select * into p from public.spry_wl_projects where id=a for update; k:=p_data->>'kind'; if not f and (not spry_private.wl_project(a) or p.state<>'accepted' or k in ('task','expense')) then raise exception 'Access denied' using errcode='42501'; end if;
  stage:=null; amount:=(p_data->>'amount_cents')::bigint;
  if p.implementation_order_id is not null and k in ('invoice','expense') then
   if k='expense' then raise exception 'Expenses included in frozen compensation; additional reimbursement requires a reviewed amendment'; end if;
   stage:=p_data->>'invoice_stage';
   if p.state<>'accepted' or not spry_private.wl_agreements(p.agency_id,p.id) or not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) or stage is null or stage not in ('deposit','final') then raise exception 'Accepted paid work order and milestone required'; end if;
   if stage='deposit' then if p.p4_final_approved_at is not null or p.p4_deposit_cents<=0 or amount is distinct from p.p4_deposit_cents then raise exception 'Invalid deposit invoice'; end if;
   else if p.p4_final_approved_at is null or (p.p4_deposit_cents>0 and not exists(select 1 from public.spry_wl_items z where z.project_id=a and z.p4_invoice_stage='deposit' and z.state='paid')) or p.wholesale_cents-p.p4_deposit_cents<=0 or amount is distinct from p.wholesale_cents-p.p4_deposit_cents then raise exception 'Approved final work and recorded deposit required'; end if; end if;
  end if;
  insert into public.spry_wl_items(project_id,kind,title,body,amount_cents,state,due,actor,p4_invoice_stage) values(a,k,p_data->>'title',coalesce(p_data->>'body',''),amount,case when k='task' then 'assigned' else 'submitted' end,(p_data->>'due')::date,u,stage) returning id into x;
 elsif p_action='item_state' then x:=(p_data->>'id')::uuid; select * into i from public.spry_wl_items where id=x for update; s:=p_data->>'state'; if not found then raise exception 'Unavailable'; end if;
  if f then if not ((i.state in ('submitted','revision','done') and s in ('approved','rejected','revision')) or (i.kind in ('invoice','expense') and i.state='approved' and s='paid' and (p_data->>'externally_paid')::boolean is true)) then raise exception 'Invalid transition'; end if;
   if i.p4_invoice_stage is not null then select * into p from public.spry_wl_projects where id=i.project_id for update;
    if s='approved' and (p.state<>'accepted' or not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) or not spry_private.wl_agreements(p.agency_id,p.id) or (i.p4_invoice_stage='final' and p.p4_final_approved_at is null)) then raise exception 'Current work order and verified payment required'; end if;
    if s='paid' then if coalesce(p_data->>'payment_reference','') !~ '^[A-Za-z0-9_.:-]{3,120}$' then raise exception 'Confirmed external payment reference required'; end if; update public.spry_wl_items set p4_payment_reference=p_data->>'payment_reference' where id=x; end if;
   end if;
  elsif not spry_private.wl_project(i.project_id) or i.kind<>'task' or i.state not in ('assigned','working','revision') or s not in ('working','done') then raise exception 'Access denied' using errcode='42501'; end if; update public.spry_wl_items set state=s where id=x;
 elsif p_action='file_begin' then a:=(p_data->>'project_id')::uuid; select * into p from public.spry_wl_projects where id=a for update; if not f and (not spry_private.wl_project(a) or p.state<>'accepted') then raise exception 'Access denied' using errcode='42501'; end if; if p.p4_final_approved_at is not null then raise exception 'Final work is frozen; reviewed change order required'; end if; if (select count(*) from public.spry_wl_files where project_id=a and state='uploading')>=10 then raise exception 'Upload registration limit'; end if; if p_data->>'mime' not in ('application/pdf','application/zip','image/png','image/jpeg','text/plain','video/mp4') then raise exception 'Invalid file type'; end if; x:=gen_random_uuid(); y:=(p_data->>'prior_id')::uuid; if y is not null and not exists(select 1 from public.spry_wl_files where id=y and project_id=a) then raise exception 'Version scope mismatch'; end if; insert into public.spry_wl_files(id,project_id,prior_id,filename,mime,bytes,object_path,actor) values(x,a,y,p_data->>'filename',p_data->>'mime',(p_data->>'bytes')::int,a||'/'||x,u); return jsonb_build_object('id',x,'object_path',a||'/'||x);
 elsif p_action='file_review' and f then x:=(p_data->>'id')::uuid; s:=p_data->>'state'; select p0.* into p from public.spry_wl_projects p0 join public.spry_wl_files v0 on v0.project_id=p0.id where v0.id=x for update of p0; if p.p4_final_approved_at is not null then raise exception 'Final work frozen'; end if; update public.spry_wl_files set state=s where id=x and state='quarantine' and (s in ('revision','rejected') or (s='approved' and (p_data->>'malware_reviewed')::boolean is true and (p_data->>'metadata_reviewed')::boolean is true)); if not found then raise exception 'Review required'; end if;
 elsif p_action='publish' and f then x:=(p_data->>'id')::uuid; select * into v from public.spry_wl_files where id=x for update; if v.state is distinct from 'approved' then raise exception 'Approved file required'; end if; insert into public.spry_wl_publications(file_id,client_id,title) select x,client_id,p_data->>'title' from public.spry_wl_projects where id=v.project_id returning id into x;
 elsif p_action='publication_state' then x:=(p_data->>'id')::uuid; select * into r from public.spry_wl_publications where id=x for update; s:=p_data->>'state'; if r.id is null or not coalesce(((f and s='withdrawn') or (spry_private.wl_customer(r.client_id) and r.state='published' and s in ('accepted','revision'))),false) then raise exception 'Access denied' using errcode='42501'; end if; update public.spry_wl_publications set state=s where id=x;
 elsif p_action='download' then x:=(p_data->>'id')::uuid; if p_data->>'customer'='true' then select v0.* into v from public.spry_wl_publications r0 join public.spry_wl_files v0 on v0.id=r0.file_id where r0.id=x and r0.state in ('published','accepted','revision') and v0.state='approved' and spry_private.wl_customer(r0.client_id); else select * into v from public.spry_wl_files where id=x and state not in ('uploading','removed') and (f or (spry_private.wl_project(project_id) and exists(select 1 from public.spry_wl_members m join public.spry_wl_projects p0 on p0.agency_id=m.agency_id where p0.id=spry_wl_files.project_id and m.user_id=spry_wl_files.actor))); end if; if v.id is null then raise exception 'Access denied' using errcode='42501'; end if; return jsonb_build_object('object_path',v.object_path,'filename',v.filename,'mime',v.mime);
 elsif p_action='notification_settings' and f then if exists(select 1 from jsonb_array_elements_text(p_data->'recipients') e where e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') or jsonb_array_length(p_data->'recipients')>5 then raise exception 'Invalid recipients'; end if; update public.spry_wl_notify_settings set recipients=array(select distinct jsonb_array_elements_text(p_data->'recipients')),categories=array(select jsonb_array_elements_text(p_data->'categories')),enabled=(p_data->>'enabled')::boolean,daily_hour=coalesce((p_data->>'daily_hour')::int,daily_hour),weekly_day=coalesce((p_data->>'weekly_day')::int,weekly_day) where id;
 else raise exception 'Access denied' using errcode='42501'; end if;
 insert into public.spry_wl_audit(actor,action,target) values(u,p_action,x); return jsonb_build_object('ok',true,'id',x);
end $$;

create or replace function spry_private.p4_order_packet(oid uuid,cid uuid) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare snap text; projection text; r jsonb; identities text[]; begin
 if not spry_private.wl_p4_paid(oid,cid) then raise exception 'Verified signed paid implementation required' using errcode='42501'; end if;
 select a.proposal_snapshot,array[c.name,c.company,c.email,a.signer_name,a.signer_email,w.name,split_part(c.email,'@',2)]||array(select part from regexp_split_to_table(c.name||' '||a.signer_name,'[[:space:]]+') part where length(part)>=3) into snap,identities from public.spry_agreement_acceptances a join public.spry_contacts c on c.id=a.contact_id join public.spry_clients w on w.id=c.client_id where a.order_id=oid and w.id=cid;
 projection:=snap;
 if exists(select 1 from public.spry_orders where id=oid and p4_partnership_request_id is not null) then
  identities:=identities||array[snap::jsonb->>'company'];projection:=(snap::jsonb->'scope')::text;
 end if;
 r:=spry_private.p4_packet_candidate(projection,identities);
 if (r->>'ready')::boolean then r:=r||jsonb_build_object('sha256',encode(sha256(convert_to(oid::text||':'||snap||':'||(r->>'brief'),'UTF8')),'hex')); end if;
 return r;
end $$;
create or replace function public.spry_p4_issue_partnership_quote(p_id uuid,p_revision integer,p_amount bigint,p_cost bigint,p_scope jsonb,p_valid_until date,p_actor uuid) returns text language plpgsql security invoker set search_path='' as $$
declare r public.spry_corporate_requests; mb integer; pv integer; q jsonb; h text; k text; v text; begin
 if not exists(select 1 from public.spry_founders where user_id=p_actor) or not spry_private.p4_verified_account(p_actor,null) then raise exception 'Verified founder required' using errcode='42501'; end if;
 select * into r from public.spry_corporate_requests where id=p_id for update;
 if r.id is null or r.offer<>'partnership' or r.status<>'approved_for_discussion' or r.revision is distinct from p_revision or r.p4_quote is not null or r.purchase_role<>'authorized_signer' or not exists(select 1 from public.spry_corporate_request_reviews x where x.request_id=r.id and x.next_revision=r.revision and x.new_status='approved_for_discussion' and x.note like 'Founder-attested discovery call completed ____-__-__. Scope review only; no quote, agreement, charge or fulfillment authorization.%') then raise exception 'Current authorized Partnership discovery record required'; end if;
 if p_amount is null or p_amount not between 2500000 and 1000000000 or p_cost is null or p_cost<0 or p_cost>p_amount or p_valid_until is null or p_valid_until<(now() at time zone 'UTC')::date or p_valid_until>(now() at time zone 'UTC')::date+30 then raise exception 'Invalid price, cost or expiry'; end if;
 select version,margin_bps into pv,mb from public.spry_blueprint_policy_versions order by version desc limit 1;
 if pv is null or p_cost>floor(p_amount::numeric*(10000-mb)/10000) then raise exception 'Current margin policy requires lower costs or revised price'; end if;
 if jsonb_typeof(p_scope) is distinct from 'object' or octet_length(p_scope::text)>90000 or (select count(*) from jsonb_object_keys(p_scope))<>6 then raise exception 'Complete exact scope required'; end if;
 foreach k in array array['deliverables','dependencies','milestones','acceptance','exclusions','handover'] loop
  v:=p_scope->>k;
  if jsonb_typeof(p_scope->k) is distinct from 'string' or length(btrim(coalesce(v,''))) not between 20 and 3000 or v~*'(\[complete\]|\{\{|\}\}|(api[_ -]?key|secret[_ -]?key|password|access[_ -]?token)[[:space:]]*[:=])' then raise exception 'Incomplete or unsafe scope'; end if;
 end loop;
 q:=jsonb_build_object('schema',1,'request_id',r.id,'request_revision',r.revision,'amount_cents',p_amount,'forecast_cost_cents',p_cost,'margin_policy_version',pv,'margin_bps',mb,'currency','USD','scope',p_scope,'valid_until',p_valid_until,'issued_at',now(),'issued_by',p_actor);
 h:=encode(sha256(convert_to(q::text,'UTF8')),'hex');
 update public.spry_corporate_requests set p4_quote=q,p4_quote_hash=h,p4_quote_state='offered',updated_at=now() where id=r.id;
 return h;
end $$;

create or replace function public.spry_p4_respond_partnership_quote(p_id uuid,p_hash text,p_actor uuid,p_email text,p_response text) returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.spry_corporate_requests; next_state text; begin
 if p_response is null or p_response not in ('request_agreement','decline') or not spry_private.p4_verified_account(p_actor,p_email) then raise exception 'Verified customer required' using errcode='42501'; end if;
 select * into r from public.spry_corporate_requests where id=p_id and user_id=p_actor and email=p_email for update;
 if r.id is null or r.purchase_role<>'authorized_signer' or r.offer<>'partnership' or r.p4_quote_state is distinct from 'offered' or r.p4_quote_hash is distinct from p_hash or p_hash is distinct from encode(sha256(convert_to(r.p4_quote::text,'UTF8')),'hex') or (r.p4_quote->>'valid_until')::date<(now() at time zone 'UTC')::date or (r.p4_quote->>'request_revision')::integer<>r.revision then raise exception 'Current unexpired offer required'; end if;
 next_state:=case when p_response='request_agreement' then 'agreement_requested' else 'declined' end;
 update public.spry_corporate_requests set p4_quote_state=next_state,p4_quote_response_at=now(),updated_at=now() where id=r.id;
 return true;
end $$;

create or replace function public.spry_p4_withdraw_partnership_quote(p_id uuid,p_hash text,p_actor uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.spry_founders where user_id=p_actor) or not spry_private.p4_verified_account(p_actor,null) then raise exception 'Verified founder required' using errcode='42501';end if;
 update public.spry_corporate_requests set p4_quote_state='withdrawn',p4_quote_response_at=now(),updated_at=now() where id=p_id and p4_quote_hash=p_hash and p4_quote_state in ('offered','agreement_requested');return found;
end $$;

create or replace function public.spry_p4_authorize_partnership_order(p_request uuid,p_hash text,p_actor uuid,p_email text,p_signer text,p_msa uuid,p_sow uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.spry_corporate_requests; c public.spry_contacts; o public.spry_orders; m public.spry_agreement_templates; s public.spry_agreement_templates; a public.spry_agreement_acceptances; snapshot text; mb integer; begin
 if not spry_private.p4_verified_account(p_actor,p_email) or length(btrim(coalesce(p_signer,''))) not between 2 and 120 then raise exception 'Verified authorized signer required';end if;
 select * into r from public.spry_corporate_requests where id=p_request and user_id=p_actor and email=p_email for update;
 if r.id is null or r.offer<>'partnership' or r.purchase_role<>'authorized_signer' or r.p4_quote_state is distinct from 'agreement_requested' or r.p4_quote_hash is distinct from p_hash or p_hash is distinct from encode(sha256(convert_to(r.p4_quote::text,'UTF8')),'hex') or (r.p4_quote->>'request_revision')::int<>r.revision or (r.p4_quote->>'valid_until')::date<(now() at time zone 'UTC')::date then raise exception 'Current exact proposal required';end if;
 select * into o from public.spry_orders where p4_partnership_request_id=r.id;
 if o.id is not null then
  select * into a from public.spry_agreement_acceptances where order_id=o.id;
  if a.actor=p_actor and a.signer_email=p_email and a.signer_name=btrim(p_signer) and a.template_id=p_sow and (a.proposal_snapshot::jsonb->>'msa_id')::uuid=p_msa and a.proposal_snapshot::jsonb->>'quote_hash'=p_hash then return o.id;end if;
  raise exception 'Existing authorization differs';
 end if;
 select margin_bps into mb from public.spry_blueprint_policy_versions order by version desc limit 1;
 if mb is null or (r.p4_quote->>'forecast_cost_cents')::numeric>floor((r.p4_quote->>'amount_cents')::numeric*(10000-mb)/10000) then raise exception 'Current margin policy requires review';end if;
 if not exists(select 1 from public.spry_commercial_settings where id and checkout_terms_required) then raise exception 'Approved terms required';end if;
 perform pg_advisory_xact_lock(hashtextextended('spry_agreement:customer-msa',0));
 perform pg_advisory_xact_lock(hashtextextended('spry_agreement:private-engagement-sow',0));
 select * into m from public.spry_agreement_templates where kind='customer-msa' order by version desc limit 1;
 select * into s from public.spry_agreement_templates where kind='private-engagement-sow' order by version desc limit 1;
 if m.id is distinct from p_msa or s.id is distinct from p_sow or m.id is null or s.id is null or length(btrim(coalesce(m.counsel_reference,''))) not between 8 and 200 or length(btrim(coalesce(s.counsel_reference,''))) not between 8 and 200 or m.body_hash is distinct from encode(sha256(convert_to(m.body,'UTF8')),'hex') or s.body_hash is distinct from encode(sha256(convert_to(s.body,'UTF8')),'hex') then raise exception 'Current counsel-reviewed templates required';end if;
 insert into public.spry_contacts(email,name,company,source) values(p_email,btrim(p_signer),r.company,'partnership') on conflict(email) do nothing;
 select * into c from public.spry_contacts where email=p_email for update;
 if c.client_id is not null or c.stage='closed' or exists(select 1 from public.spry_orders where contact_id=c.id) then raise exception 'Existing customer purchase requires concierge review';end if;
 snapshot:=jsonb_build_object('schema',1,'request_id',r.id,'quote_hash',p_hash,'company',r.company,'amount_cents',(r.p4_quote->>'amount_cents')::bigint,'currency','USD','scope',r.p4_quote->'scope','msa_id',m.id,'msa_version',m.version,'msa_hash',m.body_hash,'msa_body',m.body)::text;
 insert into public.spry_orders(contact_id,kind,amount,proposal_revision,p4_partnership_request_id) values(c.id,'implementation',(r.p4_quote->>'amount_cents')::integer,r.revision,r.id) returning * into o;
 insert into public.spry_agreement_acceptances(order_id,template_id,contact_id,actor,signer_name,signer_email,proposal_snapshot) values(o.id,s.id,c.id,p_actor,btrim(p_signer),p_email,snapshot);
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'partnership_order_authorized_for_signature',o.id);
 return o.id;
end $$;

create or replace function public.spry_p4_reserve_partnership_signature(p_order uuid,p_acceptance uuid,p_hash text,p_actor uuid,p_limit integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders; a public.spry_agreement_acceptances; r public.spry_corporate_requests; s public.spry_external_signatures; begin
 if p_limit is null or p_limit not between 1 and 20 or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid signing budget or hash';end if;
 perform pg_advisory_xact_lock(73945161);
 select * into o from public.spry_orders where id=p_order for update;
 if o.id is null or o.p4_partnership_request_id is null or o.status<>'pending' or o.stripe_session is not null then raise exception 'Pending Partnership signature order required';end if;
 select * into r from public.spry_corporate_requests where id=o.p4_partnership_request_id;
 select * into a from public.spry_agreement_acceptances where id=p_acceptance and order_id=o.id and contact_id=o.contact_id and actor=p_actor;
 if a.id is null or r.user_id<>p_actor or r.email<>a.signer_email or not spry_private.p4_verified_account(p_actor,r.email) or r.p4_quote_state<>'agreement_requested' or r.p4_quote_hash is distinct from a.proposal_snapshot::jsonb->>'quote_hash' or r.p4_quote->'scope' is distinct from a.proposal_snapshot::jsonb->'scope' or (a.proposal_snapshot::jsonb->>'amount_cents')::integer<>o.amount or (r.p4_quote->>'valid_until')::date<(now() at time zone 'UTC')::date then raise exception 'Exact current agreement required';end if;
 select * into s from public.spry_external_signatures where order_id=o.id;
 if s.id is not null then if s.acceptance_id is distinct from a.id or s.source_sha256 is distinct from p_hash then raise exception 'Signature binding mismatch';end if;return to_jsonb(s)||jsonb_build_object('claimed',false);end if;
 if (select count(*) from public.spry_external_signatures where created_at>now()-interval '24 hours')>=p_limit then raise exception 'SIGNATURE_BUDGET_EXHAUSTED';end if;
 insert into public.spry_external_signatures(order_id,contact_id,kind,template_id,signer_name,signer_email,state,created_by,acceptance_id,source_sha256) values(o.id,o.contact_id,'implementation',a.template_id,a.signer_name,a.signer_email,'creating',p_actor,a.id,p_hash) returning * into s;
 return to_jsonb(s)||jsonb_build_object('claimed',true);
end $$;

revoke all on function public.spry_p4_partnership_signature_ready(uuid) from public,anon,authenticated;
grant execute on function public.spry_p4_partnership_signature_ready(uuid) to service_role;
revoke all on function spry_private.wl_action_before_relay(text,jsonb),spry_private.wl_p4_paid(uuid,uuid),spry_private.p4_order_packet(uuid,uuid) from public,anon,authenticated;
commit;
