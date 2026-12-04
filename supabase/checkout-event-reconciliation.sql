begin;
create function public.spry_apply_checkout_event(p_order uuid,p_session text,p_amount integer,p_email text,p_intent text,p_event text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; c public.spry_contacts%rowtype; wid uuid; e public.spry_payment_exceptions%rowtype;
begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found then raise exception 'unknown order'; end if;
 select * into c from public.spry_contacts where id=o.contact_id;
 if not found or p_amount is distinct from o.amount or lower(p_email) is distinct from lower(c.email)
 or p_event is null or p_event !~ '^evt_[A-Za-z0-9]+$' or p_intent is null or p_intent !~ '^pi_[A-Za-z0-9]+$'
 or p_session is null or p_session !~ '^cs_live_[A-Za-z0-9]+$' then raise exception 'payment mismatch'; end if;
 if exists(select 1 from public.spry_checkout_rotations where order_id=p_order and (previous_session=p_session or next_session is null)) then
  insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id)
  values(p_event,'checkout.rotation_paid_hold',p_session,p_intent,p_order) on conflict(event_id) do nothing;
  select * into e from public.spry_payment_exceptions where event_id=p_event;
  if e.event_type<>'checkout.rotation_paid_hold' or e.order_id is distinct from p_order or e.provider_object is distinct from p_session or e.payment_intent is distinct from p_intent then raise exception 'event conflict'; end if;
  return jsonb_build_object('state','held');
 end if;
 if exists(select 1 from public.spry_payment_exceptions where order_id=p_order and event_type='checkout.rotation_paid_hold') then
  insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id)
  values(p_event,'checkout.rotation_paid_hold',p_session,p_intent,p_order) on conflict(event_id) do nothing;
  select * into e from public.spry_payment_exceptions where event_id=p_event;
  if e.event_type<>'checkout.rotation_paid_hold' or e.order_id is distinct from p_order or e.provider_object is distinct from p_session or e.payment_intent is distinct from p_intent then raise exception 'event conflict'; end if;
  return jsonb_build_object('state','held');
 end if;
 wid:=public.spry_apply_rotated_payment(p_order,p_session,p_amount,p_email,p_intent);
 return jsonb_build_object('state','applied','workspace',wid);
end $$;
revoke all on function public.spry_apply_checkout_event(uuid,text,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.spry_apply_checkout_event(uuid,text,integer,text,text,text) to service_role;
create function public.spry_block_held_checkout_change() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.spry_payment_exceptions where order_id=new.order_id and event_type='checkout.rotation_paid_hold') then raise exception 'payment reconciliation required'; end if;
 return new;
end $$;
create trigger spry_block_held_checkout_change before insert or update on public.spry_checkout_rotations for each row execute function public.spry_block_held_checkout_change();
commit;
