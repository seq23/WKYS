-- Bind each new discounted Transformation to one original paid Blueprint.
begin;
lock table public.spry_orders in share row exclusive mode;
do $$ begin
 if exists(select 1 from public.spry_orders where kind='implementation' and status='pending') then
  raise exception 'RECONCILE_PENDING_IMPLEMENTATION_ORDERS_BEFORE_CREDIT_MIGRATION';
 end if;
end $$;
alter table public.spry_orders add column blueprint_credit_order_id uuid references public.spry_orders(id);
create unique index spry_one_blueprint_credit on public.spry_orders(blueprint_credit_order_id) where blueprint_credit_order_id is not null;
create function public.spry_bind_blueprint_credit() returns trigger language plpgsql security invoker set search_path='' as $$
declare credit public.spry_orders%rowtype;
begin
 if tg_op='UPDATE' then
  if new.blueprint_credit_order_id is distinct from old.blueprint_credit_order_id or new.kind is distinct from old.kind or new.contact_id is distinct from old.contact_id then
   raise exception 'immutable order identity or credit';
  end if;
  if new.kind<>'implementation' or not ((new.status='paid' and old.status is distinct from 'paid') or (new.stripe_session is not null and new.stripe_session is distinct from old.stripe_session)) then return new; end if;
 elsif new.kind<>'implementation' then
  if new.blueprint_credit_order_id is not null then raise exception 'invalid credit order'; end if;
  return new;
 else
  if new.status<>'pending' or new.stripe_session is not null then raise exception 'implementation must begin pending'; end if;
  -- Serialize new credit reservations for a contact.
  perform 1 from public.spry_contacts where id=new.contact_id for update;
  if exists(select 1 from public.spry_orders where contact_id=new.contact_id and kind='implementation') then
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
 return new;
end $$;
create trigger spry_bind_blueprint_credit before insert or update on public.spry_orders for each row execute function public.spry_bind_blueprint_credit();
revoke all on function public.spry_bind_blueprint_credit() from public,anon,authenticated;
grant execute on function public.spry_bind_blueprint_credit() to service_role;
commit;
