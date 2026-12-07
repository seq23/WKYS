-- Order Financials, Notices & Refunds (all 4 tiers: Blueprint, Transformation Credited/Direct, Partnership, Agency).
-- Additive & re-runnable. Fixes goodwill-courtesy refund traps so a partial courtesy refund never
-- suspends a workspace, destroys Blueprint credit, or freezes active agency fulfillment.
begin;

create table if not exists public.spry_order_refunds (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.spry_orders(id),
 client_id uuid references public.spry_clients(id),
 amount_cents bigint not null check (amount_cents > 0),
 refund_kind text not null check (refund_kind in ('goodwill_courtesy','cancellation_24h','reconciliation_settlement','duplicate_correction','dispute_loss')),
 preserves_entitlement boolean not null default false,
 stripe_refund_id text,
 idempotency_key text not null unique,
 reason text not null check (length(btrim(reason)) between 8 and 1000),
 settlement_release_confirmed boolean not null default false,
 agency_action text not null default 'none' check (agency_action in ('none','freeze_stop_work','rework_open')),
 net_retained_snapshot_cents bigint,
 notice_email_id text,
 actor uuid references auth.users(id),
 created_at timestamptz not null default now()
);
create index if not exists spry_order_refunds_order_idx on public.spry_order_refunds(order_id, created_at desc);
create index if not exists spry_order_refunds_client_idx on public.spry_order_refunds(client_id, created_at desc);

create table if not exists public.spry_order_notices (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.spry_orders(id),
 client_id uuid references public.spry_clients(id),
 notice_kind text not null check (notice_kind in ('blueprint_delay_update','blueprint_revision_window','client_caused_delay_extension','spry_schedule_update','termination_reconciliation','goodwill_refund_notice','full_refund_notice')),
 subject text not null check (length(btrim(subject)) between 3 and 300),
 body text not null check (length(btrim(body)) between 10 and 20000),
 new_target_date date,
 blocker_summary text,
 resend_email_id text,
 actor uuid references auth.users(id),
 created_at timestamptz not null default now()
);
create index if not exists spry_order_notices_order_idx on public.spry_order_notices(order_id, created_at desc);
create index if not exists spry_order_notices_client_idx on public.spry_order_notices(client_id, created_at desc);

alter table public.spry_order_refunds enable row level security;
revoke all on public.spry_order_refunds from public,anon,authenticated,service_role;
grant select,insert,update on public.spry_order_refunds to service_role;

alter table public.spry_order_notices enable row level security;
revoke all on public.spry_order_notices from public,anon,authenticated,service_role;
grant select,insert on public.spry_order_notices to service_role;

drop trigger if exists spry_audit_mutation on public.spry_order_refunds;
create trigger spry_audit_mutation after insert or update or delete on public.spry_order_refunds
 for each row execute function spry_private.audit_mutation();

drop trigger if exists spry_audit_mutation on public.spry_order_notices;
create trigger spry_audit_mutation after insert or update or delete on public.spry_order_notices
 for each row execute function spry_private.audit_mutation();

-- Helper: total goodwill courtesy refunds that explicitly preserve entitlement on an order.
create or replace function spry_private.goodwill_refunded_cents(p_order uuid)
returns bigint language sql stable security definer set search_path='' as $$
 select coalesce(sum(r.amount_cents),0)::bigint
 from public.spry_order_refunds r
 where r.order_id = p_order
   and r.refund_kind = 'goodwill_courtesy'
   and r.preserves_entitlement = true
$$;
revoke all on function spry_private.goodwill_refunded_cents(uuid) from public,anon,authenticated,service_role;
grant execute on function spry_private.goodwill_refunded_cents(uuid) to service_role;

-- Nuclear SQL Trap #1 fix: goodwill_courtesy refunds with preserves_entitlement=true
-- must NEVER trigger payment hold or workspace suspension in spry_observe_payment
-- (also invoked by spry_observe_payment_versioned).
create or replace function public.spry_observe_payment(p_order uuid,p_intent text,p_collected bigint,p_refunded bigint,p_fee bigint,p_dispute text) returns void language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; wid uuid; w public.spry_clients%rowtype; h public.spry_payment_holds%rowtype; bad boolean; complete boolean; begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.paid_at is null or o.stripe_payment_intent is distinct from p_intent or p_refunded>p_collected or p_collected<0 or p_refunded<0 then raise exception 'payment observation mismatch'; end if;
 select client_id into wid from public.spry_contacts where id=o.contact_id;
 select * into w from public.spry_clients where id=wid for update;
 insert into public.spry_financial_observations(order_id,intent_id,collected_cents,refunded_cents,fee_cents,dispute_state,currency) values(o.id,p_intent,p_collected,p_refunded,p_fee,p_dispute,'usd') on conflict(order_id) do update set collected_cents=excluded.collected_cents,refunded_cents=excluded.refunded_cents,fee_cents=excluded.fee_cents,dispute_state=excluded.dispute_state,observed_at=now();
 if wid is null then return; end if;
 bad:=exists(select 1 from public.spry_orders x join public.spry_financial_observations f on f.order_id=x.id where x.contact_id=o.contact_id and (f.dispute_state in ('open','lost') or f.collected_cents-greatest(0,f.refunded_cents-spry_private.goodwill_refunded_cents(x.id))<x.amount) and x.paid_at is not null);
 complete:=not exists(select 1 from public.spry_orders x left join public.spry_financial_observations f on f.order_id=x.id where x.contact_id=o.contact_id and x.paid_at is not null and (x.payment_event_version<>x.payment_reconciled_version or f.order_id is null or f.observed_at<now()-interval '1 day' or f.dispute_state not in ('none','won') or f.collected_cents-greatest(0,f.refunded_cents-spry_private.goodwill_refunded_cents(x.id))<x.amount));
 select * into h from public.spry_payment_holds where client_id=wid for update;
 if bad and w.service_tier in ('assessment','implementation') then
  insert into public.spry_payment_holds(client_id,prior_tier,state,reason) values(wid,w.service_tier,'active','Verified payment shortfall or dispute') on conflict(client_id) do update set prior_tier=excluded.prior_tier,state='active',reason=excluded.reason,updated_at=now() where spry_payment_holds.state<>'manual';
  update public.spry_clients set service_tier='suspended' where id=wid;
 elsif not bad and complete and h.state='active' and w.service_tier='suspended' and (select auto_restore_enabled from public.spry_commercial_settings where id) and not exists(select 1 from public.spry_payment_exceptions e join public.spry_orders x on x.id=e.order_id where x.contact_id=o.contact_id and e.state='suspended') then
  update public.spry_clients set service_tier=h.prior_tier where id=wid;
  update public.spry_payment_holds set state='restored',updated_at=now() where client_id=wid;
 end if;
end $$;
revoke all on function public.spry_observe_payment(uuid,text,bigint,bigint,bigint,text) from public,anon,authenticated;
grant execute on function public.spry_observe_payment(uuid,text,bigint,bigint,bigint,text) to service_role;

-- Nuclear SQL Trap #2 fix: goodwill_courtesy refunds with preserves_entitlement=true
-- must NEVER destroy Blueprint credit or freeze active agency fulfillment.
create or replace function spry_private.wl_entitled(pid uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.spry_wl_projects p join public.spry_clients c on c.id=p.client_id where p.id=pid and c.service_tier='implementation' and p.retired_implementation_order_id is null
 and not exists(select 1 from public.spry_payment_holds h where h.client_id=c.id and h.state<>'restored')
 and (p.implementation_order_id is null or exists(select 1 from public.spry_orders o join public.spry_contacts k on k.id=o.contact_id join public.spry_financial_observations f on f.order_id=o.id where o.id=p.implementation_order_id and k.client_id=c.id and o.status='paid' and k.stage<>'closed' and o.payment_event_version=o.payment_reconciled_version and f.collected_cents=o.amount and greatest(0,f.refunded_cents-spry_private.goodwill_refunded_cents(o.id))=0 and f.dispute_state in ('none','won') and (o.blueprint_credit_order_id is null or exists(select 1 from public.spry_orders b join public.spry_financial_observations bf on bf.order_id=b.id where b.id=o.blueprint_credit_order_id and b.contact_id=o.contact_id and b.status='paid' and b.payment_event_version=b.payment_reconciled_version and bf.collected_cents=b.amount and greatest(0,bf.refunded_cents-spry_private.goodwill_refunded_cents(b.id))=0 and bf.dispute_state in ('none','won'))))))
$$;
revoke all on function spry_private.wl_entitled(uuid) from public,anon,authenticated,service_role;

create or replace function spry_private.wl_p4_paid(p_order uuid,p_client uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id join public.spry_clients w on w.id=c.client_id join public.spry_financial_observations f on f.order_id=o.id
 where o.id=p_order and w.id=p_client and w.service_tier='implementation' and c.stage<>'closed' and o.kind='implementation' and o.status='paid' and o.paid_at is not null and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null and (o.amount in (850000,1000000) or o.p4_partnership_request_id is not null) and o.payment_event_version=o.payment_reconciled_version and f.observed_at>=now()-interval '1 day' and f.collected_cents=o.amount and greatest(0,f.refunded_cents-spry_private.goodwill_refunded_cents(o.id))=0 and f.dispute_state in ('none','won') and public.spry_implementation_signature_ready(o.id) and not exists(select 1 from public.spry_payment_holds h where h.client_id=w.id and h.state<>'restored')
 and ((o.p4_partnership_request_id is not null and o.blueprint_credit_order_id is null and exists(select 1 from public.spry_commercial_settings where id and p4_structured_packet_enabled)) or (o.amount=1000000 and o.blueprint_credit_order_id is null) or (o.amount=850000 and exists(select 1 from public.spry_orders b join public.spry_financial_observations bf on bf.order_id=b.id where b.id=o.blueprint_credit_order_id and b.contact_id=o.contact_id and b.kind='assessment' and b.status='paid' and b.amount=150000 and b.paid_at is not null and b.blueprint_test_promotion_id is null and left(b.stripe_session,8)='cs_live_' and b.payment_event_version=b.payment_reconciled_version and bf.observed_at>=now()-interval '1 day' and bf.collected_cents=b.amount and greatest(0,bf.refunded_cents-spry_private.goodwill_refunded_cents(b.id))=0 and bf.dispute_state in ('none','won')))));
$$;
revoke all on function spry_private.wl_p4_paid(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function public.spry_implementation_signature_ready(p_order uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select case when exists(select 1 from public.spry_orders where id=p_order and p4_partnership_request_id is not null) then public.spry_p4_partnership_signature_ready(p_order) else exists(select 1 from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id left join public.spry_assessments a on a.client_id=c.client_id left join public.spry_direct_transformations d on d.contact_id=c.id join public.spry_agreement_acceptances x on x.order_id=o.id and x.contact_id=c.id join public.spry_agreement_templates t on t.id=x.template_id and t.kind='implementation' join public.spry_external_signatures s on s.order_id=o.id and s.contact_id=c.id and s.acceptance_id=x.id and s.template_id=t.id
 where o.id=p_order and o.kind='implementation' and s.kind='implementation' and ((o.amount=850000 and a.status='published' and a.proposal_approved and a.revision=o.proposal_revision and a.proposal=x.proposal_snapshot) or (o.amount=1000000 and o.blueprint_credit_order_id is null and d.approved_at is not null and d.owner_id=x.actor and d.revision=o.proposal_revision and d.scope::text=x.proposal_snapshot)) and x.signer_email=c.email and s.signer_email=x.signer_email and s.signer_name=x.signer_name and s.state='completed' and s.provider_document_id is not null and s.verified_at is not null and s.source_sha256 ~ '^[a-f0-9]{64}$' and s.archive_sha256 ~ '^[a-f0-9]{64}$' and s.archive_path='signwell/'||s.id::text||'/'||s.provider_document_id::text||'.pdf' and s.archive_bytes between 100 and 20000000 and s.provider_snapshot->'test_mode'='false'::jsonb and s.provider_snapshot->>'id'=s.provider_document_id::text and lower(s.provider_snapshot->>'status')='completed' and s.provider_snapshot->'metadata'->>'wkys_order'=o.id::text and s.provider_snapshot->'metadata'->>'wkys_acceptance'=x.id::text and s.provider_snapshot->'metadata'->>'wkys_source_sha256'=s.source_sha256 and (o.amount=1000000 or exists(select 1 from public.spry_orders p where p.id=o.blueprint_credit_order_id and p.contact_id=o.contact_id and p.kind='assessment' and p.status='paid' and p.amount=150000 and not exists(select 1 from public.spry_financial_observations f where f.order_id=p.id and (f.collected_cents-greatest(0,f.refunded_cents-spry_private.goodwill_refunded_cents(p.id))<p.amount or f.dispute_state not in ('none','won')))))) end;
$$;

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
   (f.collected_cents-greatest(0,f.refunded_cents-spry_private.goodwill_refunded_cents(credit.id))<credit.amount or f.dispute_state not in ('none','won'))) then
    raise exception 'credit refund or dispute requires reconciliation';
 end if;
 return new;
end $$;

commit;
