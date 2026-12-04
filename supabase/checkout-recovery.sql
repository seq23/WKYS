-- Apply after funnel-automation and all payment migrations; feature remains disabled by default.
begin;
create table public.spry_checkout_rotations (
 order_id uuid not null references public.spry_orders(id),
 attempt_id uuid primary key default gen_random_uuid(),
 previous_session text not null unique,
 next_session text unique,
 created_at timestamptz not null default now(),
 bound_at timestamptz,
 check(previous_session ~ '^cs_live_[A-Za-z0-9]+$'),
 check(next_session is null or next_session ~ '^cs_live_[A-Za-z0-9]+$')
);
alter table public.spry_checkout_rotations enable row level security;
revoke all on public.spry_checkout_rotations from public,anon,authenticated;
grant select,insert,update on public.spry_checkout_rotations to service_role;
create function public.spry_reserve_checkout_rotation(p_order uuid,p_previous text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; a public.spry_checkout_rotations%rowtype;
begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.kind<>'assessment' or o.status<>'pending' or o.stripe_session is distinct from p_previous then raise exception 'order changed'; end if;
 select * into a from public.spry_checkout_rotations where previous_session=p_previous;
 if not found then
  insert into public.spry_checkout_rotations(order_id,previous_session) values(p_order,p_previous) returning * into a;
 end if;
 if a.order_id<>p_order or a.next_session is not null or a.created_at<now()-interval '23 hours' then raise exception 'rotation needs reconciliation'; end if;
 return to_jsonb(a);
end $$;
create function public.spry_bind_checkout_rotation(p_order uuid,p_attempt uuid,p_session text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; a public.spry_checkout_rotations%rowtype;
begin
 select * into o from public.spry_orders where id=p_order for update;
 select * into a from public.spry_checkout_rotations where attempt_id=p_attempt and order_id=p_order for update;
 if not found or o.status is distinct from 'pending' then return false; end if;
 if a.next_session=p_session and o.stripe_session=p_session then return true; end if;
 if a.next_session is not null or o.stripe_session is distinct from a.previous_session then return false; end if;
 update public.spry_orders set stripe_session=p_session where id=p_order;
 update public.spry_checkout_rotations set next_session=p_session,bound_at=now() where attempt_id=p_attempt;
 return true;
end $$;
revoke all on function public.spry_reserve_checkout_rotation(uuid,text),public.spry_bind_checkout_rotation(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.spry_reserve_checkout_rotation(uuid,text),public.spry_bind_checkout_rotation(uuid,uuid,text) to service_role;
-- Serialize payment application with reserve/bind. A mismatch is not acknowledged;
-- Stripe retry and founder reconciliation remain necessary for an unexpected late payment.
create function public.spry_apply_rotated_payment(p_order uuid,p_session text,p_amount integer,p_email text,p_intent text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype;
begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found then raise exception 'unknown order'; end if;
 if exists(select 1 from public.spry_checkout_rotations where order_id=p_order and next_session is null)
 then raise exception 'rotation unresolved'; end if;
 if exists(select 1 from public.spry_checkout_rotations where order_id=p_order and previous_session=p_session)
 then raise exception 'superseded payment needs reconciliation'; end if;
 return public.spry_apply_payment_v2(p_order,p_session,p_amount,p_email,p_intent);
end $$;
revoke all on function public.spry_apply_rotated_payment(uuid,text,integer,text,text) from public,anon,authenticated;
grant execute on function public.spry_apply_rotated_payment(uuid,text,integer,text,text) to service_role;
commit;
