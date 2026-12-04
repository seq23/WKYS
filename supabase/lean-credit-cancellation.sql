-- Preserve the original credit association on canceled orders. Only a never-attempted
-- order may be canceled locally. Provider-attempted orders require reconciliation.
begin;
lock table public.spry_orders in share row exclusive mode;
alter table public.spry_orders drop constraint spry_orders_status_check;
alter table public.spry_orders add constraint spry_orders_status_check
 check(status in ('pending','paid','refunded','canceled'));
drop index public.spry_one_blueprint_credit;
create unique index spry_one_blueprint_credit on public.spry_orders(blueprint_credit_order_id)
 where blueprint_credit_order_id is not null and status<>'canceled';

-- An order lock serializes cancellation with signature reservation, checkout preparation
-- and payment application. The attempt timestamp and signature record precede provider calls.
create function public.spry_unattempted_implementation(p_order uuid) returns boolean
language sql volatile security invoker set search_path='' as $$
 select exists(select 1 from public.spry_orders o
  where o.id=p_order and o.kind='implementation' and o.status='pending' and o.blueprint_credit_order_id is not null
    and o.stripe_session is null and o.stripe_payment_intent is null
    and o.signed_checkout_attempt_at is null and o.paid_at is null
    and not exists(select 1 from public.spry_external_signatures s where s.order_id=o.id)
    and not exists(select 1 from public.spry_checkout_rotations r where r.order_id=o.id)
    and not exists(select 1 from public.spry_checkout_event_receipts r where r.order_id=o.id)
    and not exists(select 1 from public.spry_checkout_exception_receipts r where r.supplied_order=o.id)
    and not exists(select 1 from public.spry_payment_exceptions e where e.order_id=o.id)
    and not exists(select 1 from public.spry_financial_observations f where f.order_id=o.id));
$$;

create or replace function public.spry_bind_blueprint_credit() returns trigger
language plpgsql security invoker set search_path='' as $$
declare credit public.spry_orders%rowtype;
begin
 if tg_op='UPDATE' then
  if new.blueprint_credit_order_id is distinct from old.blueprint_credit_order_id
     or new.kind is distinct from old.kind or new.contact_id is distinct from old.contact_id
     or new.amount is distinct from old.amount or new.proposal_revision is distinct from old.proposal_revision
     or new.id is distinct from old.id then raise exception 'immutable order identity, amount, scope or credit'; end if;
  if old.status='canceled' then raise exception 'canceled order is terminal'; end if;
  if old.signed_checkout_attempt_at is not null and new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at then
    raise exception 'checkout attempt is immutable';
  end if;
  if new.status='canceled' then
   if not public.spry_unattempted_implementation(old.id) or new.stripe_session is not null
     or new.stripe_payment_intent is not null or new.signed_checkout_attempt_at is not null or new.paid_at is not null then
      raise exception 'attempted order requires provider reconciliation';
   end if;
   return new;
  end if;
  if new.kind<>'implementation' or not ((new.status='paid' and old.status is distinct from 'paid')
     or (new.stripe_session is not null and new.stripe_session is distinct from old.stripe_session)
     or (new.signed_checkout_attempt_at is not null and old.signed_checkout_attempt_at is null)) then return new; end if;
 elsif new.kind<>'implementation' then
  if new.blueprint_credit_order_id is not null or new.status='canceled' then raise exception 'invalid credit order'; end if;
  return new;
 else
  if new.status<>'pending' or new.stripe_session is not null or new.stripe_payment_intent is not null
    or new.signed_checkout_attempt_at is not null or new.paid_at is not null then raise exception 'implementation must begin pending'; end if;
  perform 1 from public.spry_contacts where id=new.contact_id for update;
  if exists(select 1 from public.spry_orders where contact_id=new.contact_id and kind='implementation' and status<>'canceled') then
    raise exception 'prior implementation requires credit reconciliation';
  end if;
  select * into credit from public.spry_orders where contact_id=new.contact_id and kind='assessment' and status='paid' and amount=150000 for update;
  if not found then raise exception 'eligible paid Blueprint required'; end if;
  if new.blueprint_credit_order_id is not null and new.blueprint_credit_order_id<>credit.id then raise exception 'credit mismatch'; end if;
  new.blueprint_credit_order_id:=credit.id;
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

-- Trusted server only. The server authenticates the email and passes the exact
-- authenticated user and expected order; the database independently checks membership.
create function public.spry_cancel_unattempted_implementation(p_order uuid,p_client uuid,p_actor uuid,p_email text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype;
begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.kind<>'implementation' or p_email is null or not exists(
  select 1 from public.spry_contacts c join public.spry_clients w on w.id=c.client_id
   join public.spry_memberships m on m.client_id=w.id
  where c.id=o.contact_id and w.id=p_client and w.service_tier='assessment'
   and m.user_id=p_actor and c.email=lower(btrim(p_email))) then return false; end if;
 if o.status='canceled' then return true; end if;
 if not public.spry_unattempted_implementation(o.id) then return false; end if;
 update public.spry_orders set status='canceled' where id=o.id;
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'implementation_order_canceled',o.id);
 return true;
end $$;
revoke all on function public.spry_unattempted_implementation(uuid),public.spry_cancel_unattempted_implementation(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.spry_unattempted_implementation(uuid),public.spry_cancel_unattempted_implementation(uuid,uuid,uuid,text) to service_role;
commit;
