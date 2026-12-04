-- Additive repairs found by the clean-database acceptance run (CI DB job, 4 Dec 2026).
-- Each statement is re-runnable; no table, row or grant changes.

-- (a) wl_action_before_relay declares variables p and amount that shadow the subquery alias p and
-- spry_orders.amount, so every caller failed with "column reference ... is ambiguous". use_column
-- changes only statements that currently raise that error; each of them means the column.
alter function spry_private.wl_action_before_relay(text,jsonb) set plpgsql.variable_conflict=use_column;

-- (b) split_part(text, delimiter, field): the original passed the field number second, so the
-- function could not be planned ("split_part(text, integer, unknown) does not exist").
create or replace function public.spry_p4_notice_recipient(p_id uuid,p_lease uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare j public.spry_wl_notifications; pid uuid; side text; uid uuid; address text; begin
 if not coalesce((select p4_delivery_closeout_enabled from public.spry_commercial_settings where id),false) then return null; end if;
 select * into j from public.spry_wl_notifications where id=p_id and lease=p_lease and state='running' and attempts=1 and next_at>now();
 if not found or j.category not in ('p4_partner_offer','p4_relay_release','p4_customer_delivery') or j.event_key !~ '^[a-z0-9_]+:[0-9a-f-]{36}:[0-9a-f-]{36}$' or split_part(j.event_key,':',1)<>j.category or split_part(j.event_key,':',2)<>j.target::text then return null; end if;
 uid:=split_part(j.event_key,':',3)::uuid;
 if j.category='p4_partner_offer' then pid:=j.target; side:='offer';
 elsif j.category='p4_relay_release' then
  select project_id,case p4_relay_direction when 'agency_to_customer' then 'customer' when 'customer_to_agency' then 'agency' end into pid,side from public.spry_wl_items where id=j.target and state='approved' and p4_relay_text is not null;
 else select f.project_id into pid from public.spry_wl_publications r join public.spry_wl_files f on f.id=r.file_id where r.id=j.target and r.state='published' and f.state='approved'; side:='customer'; end if;
 select q.email into address from spry_private.p4_notice_people(pid,side) q where q.user_id=uid;
 if address is null then return null; end if;
 return jsonb_build_object('email',address,'audience',case when side='customer' then 'customer' else 'partner' end);
end $$;

-- (c) The table alias r on spry_checkout_exception_receipts was resolved as the record variable r
-- (spry_implementation_cancellations has no event_id), so every cancellation raised
-- 'record "r" has no field "event_id"'. Same function with the alias renamed to xr.
create or replace function public.spry_finalize_implementation_cancellation(p_order uuid,p_actor uuid,p_signature uuid,p_signature_state text,p_session text,p_event_version bigint,p_reference text,p_provider_state text)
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
 if exists(select 1 from public.spry_checkout_rotations where order_id=o.id) or exists(select 1 from public.spry_checkout_event_receipts where order_id=o.id) or exists(select 1 from public.spry_financial_observations where order_id=o.id) or exists(select 1 from public.spry_payment_exceptions e where e.order_id=o.id and (e.event_type<>'checkout.session.expired' or e.provider_object is distinct from o.stripe_session or e.payment_intent is not null)) or exists(select 1 from public.spry_checkout_exception_receipts xr join public.spry_payment_exceptions e on e.event_id=xr.event_id where xr.supplied_order=o.id and (e.event_type<>'checkout.session.expired' or e.provider_object is distinct from o.stripe_session or e.payment_intent is not null)) then raise exception 'payment history requires reconciliation'; end if;
 select * into s from public.spry_external_signatures where order_id=o.id for update;
 if not found or s.id is distinct from p_signature or s.state is distinct from p_signature_state or s.state not in ('completed','expired','canceled') or s.contact_id is distinct from o.contact_id or s.kind<>'implementation' or s.provider_document_id is null or s.acceptance_id is null or s.source_sha256 is null or s.source_sha256 !~ '^[a-f0-9]{64}$' or s.verified_at is null or s.signing_url is not null or s.provider_snapshot->'test_mode' is distinct from 'false'::jsonb or s.provider_snapshot->>'id' is distinct from s.provider_document_id::text or s.provider_snapshot->'metadata'->>'wkys_order' is distinct from o.id::text or s.provider_snapshot->'metadata'->>'wkys_acceptance' is distinct from s.acceptance_id::text or s.provider_snapshot->'metadata'->>'wkys_source_sha256' is distinct from s.source_sha256 or (case when s.state='completed' then lower(s.provider_snapshot->>'status')='completed' when s.state='expired' then lower(s.provider_snapshot->>'status')='expired' else lower(s.provider_snapshot->>'status') in ('canceled','declined') end) is distinct from true then raise exception 'signature evidence incomplete'; end if;
 if not exists(select 1 from public.spry_agreement_acceptances a where a.id=s.acceptance_id and a.order_id=o.id and a.contact_id=o.contact_id and a.template_id=s.template_id and a.signer_email=s.signer_email) then raise exception 'agreement binding mismatch'; end if;
 insert into public.spry_implementation_cancellations(order_id,actor,signature_id,signature_state,stripe_session,payment_event_version,provider_state,contract_disposition_reference) values(o.id,p_actor,s.id,s.state,o.stripe_session,o.payment_event_version,p_provider_state,btrim(p_reference)) returning * into r;
 update public.spry_orders set status='canceled',provider_canceled_at=r.created_at where id=o.id;
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'implementation_provider_cancellation_finalized',o.id);
 return jsonb_build_object('state','canceled','order_canceled',true,'credit_released',false);
end $$;
