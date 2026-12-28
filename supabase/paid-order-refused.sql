-- A live payment Stripe collected that the database then refuses to fulfil is never silent.
-- It is recorded once per Stripe session (the founder notice trigger on exceptions fires once on the insert).
-- Changes no order or payment row. Apply by hand AFTER checkout-amount-mismatch.sql (already live) and BEFORE the
-- deploy: deployed first, the webhook answers as it does today and nothing new is recorded. Safe to run again.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());

-- Called by the webhook only after a permanent refusal of a signature-verified, paid live session.
-- 'fulfilled' = this session was applied after all; 'held' = a payment hold already records it; else 'recorded'.
create or replace function public.spry_record_refused_payment(p_order uuid,p_session text,p_amount integer,p_intent text,p_reason text)
returns text language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; refunded boolean; begin
 if p_session is null or p_session !~ '^cs_live_[A-Za-z0-9_]+$' or p_amount is null or p_amount<=0 then raise exception 'invalid refused payment'; end if;
 -- The row lock waits for another delivery that is fulfilling the same order right now.
 select * into o from public.spry_orders where id=p_order for update;
 if exists(select 1 from public.spry_checkout_event_receipts where session_id=p_session and result->>'state'='applied')
  or coalesce(o.stripe_session=p_session and o.status in ('paid','refunded'),false) then return 'fulfilled'; end if;
 if exists(select 1 from public.spry_payment_exceptions where provider_object=p_session and event_type in ('checkout.rotation_paid_hold','checkout.canceled_paid_hold')) then return 'held'; end if;
 -- A full refund that arrived first leaves nothing to hold the buyer for.
 refunded := exists(select 1 from public.spry_payment_exceptions where payment_intent=nullif(p_intent,'') and event_type='charge.refunded' and note='full refund');
 insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id,state,reviewed_at,note)
 values('evt_'||md5(p_session),'checkout.paid_refused',p_session,nullif(p_intent,''),o.id,
  case when refunded then 'reviewed' else 'open' end,case when refunded then now() end,
  'paid '||p_amount||' cents; order not fulfilled; reason: '||left(coalesce(nullif(btrim(p_reason),''),'unknown'),120)||case when refunded then '; fully refunded in Stripe' else '' end)
 on conflict(event_id) do update set event_type=excluded.event_type,state=excluded.state,reviewed_at=excluded.reviewed_at,reviewer=null,note=excluded.note
  -- Only a mismatch row that promised "order went ahead" is turned into a refusal; a replay never reopens a reviewed refusal.
  where public.spry_payment_exceptions.event_type='checkout.amount_mismatch' and public.spry_payment_exceptions.note like '%order went ahead%';
 return 'recorded';
end $$;
revoke all on function public.spry_record_refused_payment(uuid,text,integer,text,text) from public,anon,authenticated;
grant execute on function public.spry_record_refused_payment(uuid,text,integer,text,text) to service_role;

-- A full refund ends the "being checked" hold on new checkouts. Rotation and canceled-order holds are not touched.
create or replace function public.spry_close_refunded_payment(p_intent text) returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_intent is null or p_intent !~ '^pi_[A-Za-z0-9_]+$' then return; end if;
 update public.spry_payment_exceptions set note='full refund' where payment_intent=p_intent and event_type='charge.refunded' and note='';
 update public.spry_payment_exceptions set state='reviewed',reviewed_at=now(),note=note||'; fully refunded in Stripe'
  where payment_intent=p_intent and state='open' and event_type in ('checkout.amount_mismatch','checkout.paid_refused');
end $$;
revoke all on function public.spry_close_refunded_payment(text) from public,anon,authenticated;
grant execute on function public.spry_close_refunded_payment(text) to service_role;

-- A refusal recorded before a later delivery fulfilled the same session closes itself in that same transaction.
create or replace function public.spry_close_fulfilled_refusal() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.spry_payment_exceptions set state='reviewed',reviewed_at=now(),note=note||'; fulfilled later'
  where provider_object=new.stripe_session and state='open' and event_type='checkout.paid_refused';
 return new;
end $$;
revoke all on function public.spry_close_fulfilled_refusal() from public,anon,authenticated;
drop trigger if exists spry_orders_close_refusal on public.spry_orders;
create trigger spry_orders_close_refusal after update on public.spry_orders for each row
 when (new.status='paid' and new.stripe_session is not null) execute function public.spry_close_fulfilled_refusal();

insert into public.spry_schema_version(migration) values('paid-order-refused') on conflict do nothing;
commit;
