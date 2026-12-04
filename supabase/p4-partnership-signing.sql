-- P4 order-bound Partnership signing only. Existing payment/activation guards remain closed.
begin;
alter table public.spry_orders add column p4_partnership_request_id uuid unique references public.spry_corporate_requests(id);
create or replace function public.spry_bind_blueprint_credit() returns trigger
language plpgsql security invoker set search_path='' as $$
declare credit public.spry_orders%rowtype;
begin
 if tg_op='UPDATE' then
  if new.p4_partnership_request_id is distinct from old.p4_partnership_request_id then raise exception 'immutable Partnership request binding';end if;
 end if;
 if new.p4_partnership_request_id is not null then
  if tg_op='UPDATE' then
   if new.id is distinct from old.id or new.kind is distinct from old.kind or new.contact_id is distinct from old.contact_id or new.amount is distinct from old.amount or new.proposal_revision is distinct from old.proposal_revision or new.blueprint_credit_order_id is distinct from old.blueprint_credit_order_id or new.status is distinct from old.status or new.stripe_session is distinct from old.stripe_session or new.stripe_payment_intent is distinct from old.stripe_payment_intent or new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at or new.provider_canceled_at is distinct from old.provider_canceled_at or new.paid_at is distinct from old.paid_at then raise exception 'Partnership checkout remains closed; preserve pending signature order'; end if;
   return new;
  end if;
  if new.kind<>'implementation' or new.status<>'pending' or new.amount not between 2500000 and 1000000000 or new.blueprint_credit_order_id is not null or new.stripe_session is not null or new.stripe_payment_intent is not null or new.signed_checkout_attempt_at is not null or new.provider_canceled_at is not null or new.paid_at is not null then raise exception 'invalid pending Partnership order'; end if;
  perform 1 from public.spry_contacts where id=new.contact_id for update;
  if exists(select 1 from public.spry_orders where contact_id=new.contact_id) or not exists(select 1 from public.spry_corporate_requests r join public.spry_contacts c on c.id=new.contact_id and c.email=r.email join auth.users u on u.id=r.user_id and lower(u.email)=r.email and u.email_confirmed_at is not null where r.id=new.p4_partnership_request_id and r.offer='partnership' and r.purchase_role='authorized_signer' and r.p4_quote_state='agreement_requested' and r.p4_quote_hash=encode(sha256(convert_to(r.p4_quote::text,'UTF8')),'hex') and r.revision=new.proposal_revision and (r.p4_quote->>'amount_cents')::bigint=new.amount and (r.p4_quote->>'valid_until')::date>=(now() at time zone 'UTC')::date and c.client_id is null and c.stage<>'closed') then raise exception 'Current independent Partnership proposal required';end if;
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
create function public.spry_p4_freeze_partnership_acceptance() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.spry_orders where id=old.order_id and p4_partnership_request_id is not null) then raise exception 'Preserve exact Partnership acceptance';end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create trigger spry_p4_freeze_partnership_acceptance before update or delete on public.spry_agreement_acceptances for each row execute function public.spry_p4_freeze_partnership_acceptance();
create function public.spry_p4_protect_authorized_quote() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.spry_orders where p4_partnership_request_id=old.id) and new.p4_quote_state is distinct from old.p4_quote_state then raise exception 'Authorized Partnership requires signed-order reconciliation';end if;
 return new;
end $$;
create trigger spry_p4_protect_authorized_quote before update on public.spry_corporate_requests for each row execute function public.spry_p4_protect_authorized_quote();
-- Scope, identity, negotiated amount and both counsel-reviewed templates are frozen in the existing acceptance record.
create function public.spry_p4_authorize_partnership_order(p_request uuid,p_hash text,p_actor uuid,p_email text,p_signer text,p_msa uuid,p_sow uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.spry_corporate_requests; c public.spry_contacts; o public.spry_orders; m public.spry_agreement_templates; s public.spry_agreement_templates; a public.spry_agreement_acceptances; snapshot text; mb integer; begin
 if not exists(select 1 from auth.users where id=p_actor and lower(email)=p_email and email_confirmed_at is not null) or length(btrim(coalesce(p_signer,''))) not between 2 and 120 then raise exception 'Verified authorized signer required';end if;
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
create function public.spry_p4_reserve_partnership_signature(p_order uuid,p_acceptance uuid,p_hash text,p_actor uuid,p_limit integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders; a public.spry_agreement_acceptances; r public.spry_corporate_requests; s public.spry_external_signatures; begin
 if p_limit is null or p_limit not between 1 and 20 or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid signing budget or hash';end if;
 perform pg_advisory_xact_lock(73945161);
 select * into o from public.spry_orders where id=p_order for update;
 if o.id is null or o.p4_partnership_request_id is null or o.status<>'pending' or o.stripe_session is not null then raise exception 'Pending Partnership signature order required';end if;
 select * into r from public.spry_corporate_requests where id=o.p4_partnership_request_id;
 select * into a from public.spry_agreement_acceptances where id=p_acceptance and order_id=o.id and contact_id=o.contact_id and actor=p_actor;
 if a.id is null or r.user_id<>p_actor or r.email<>a.signer_email or not exists(select 1 from auth.users where id=p_actor and lower(email)=r.email and email_confirmed_at is not null) or r.p4_quote_state<>'agreement_requested' or r.p4_quote_hash is distinct from a.proposal_snapshot::jsonb->>'quote_hash' or r.p4_quote->'scope' is distinct from a.proposal_snapshot::jsonb->'scope' or (a.proposal_snapshot::jsonb->>'amount_cents')::integer<>o.amount or (r.p4_quote->>'valid_until')::date<(now() at time zone 'UTC')::date then raise exception 'Exact current agreement required';end if;
 select * into s from public.spry_external_signatures where order_id=o.id;
 if s.id is not null then if s.acceptance_id is distinct from a.id or s.source_sha256 is distinct from p_hash then raise exception 'Signature binding mismatch';end if;return to_jsonb(s)||jsonb_build_object('claimed',false);end if;
 if (select count(*) from public.spry_external_signatures where created_at>now()-interval '24 hours')>=p_limit then raise exception 'SIGNATURE_BUDGET_EXHAUSTED';end if;
 insert into public.spry_external_signatures(order_id,contact_id,kind,template_id,signer_name,signer_email,state,created_by,acceptance_id,source_sha256) values(o.id,o.contact_id,'implementation',a.template_id,a.signer_name,a.signer_email,'creating',p_actor,a.id,p_hash) returning * into s;
 return to_jsonb(s)||jsonb_build_object('claimed',true);
end $$;
revoke all on function public.spry_p4_freeze_partnership_acceptance(),public.spry_p4_protect_authorized_quote(),public.spry_p4_authorize_partnership_order(uuid,text,uuid,text,text,uuid,uuid),public.spry_p4_reserve_partnership_signature(uuid,uuid,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.spry_p4_freeze_partnership_acceptance(),public.spry_p4_protect_authorized_quote(),public.spry_p4_authorize_partnership_order(uuid,text,uuid,text,text,uuid,uuid),public.spry_p4_reserve_partnership_signature(uuid,uuid,text,uuid,integer) to service_role;
commit;
