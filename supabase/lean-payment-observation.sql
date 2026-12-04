-- Compare the observation version captured BEFORE remote Stripe reads under the same order lock.
-- A stale concurrent reconciliation must not overwrite a newer hold or restore access.
begin;
create or replace function public.spry_observe_payment_if_current(p_order uuid,p_intent text,p_collected bigint,p_refunded bigint,p_fee bigint,p_dispute text,p_expected_at timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare actual_at timestamptz;
begin
 perform 1 from public.spry_orders where id=p_order for update;
 if not found then raise exception 'payment order missing'; end if;
 select observed_at into actual_at from public.spry_financial_observations where order_id=p_order;
 if actual_at is distinct from p_expected_at then return false; end if;
 perform public.spry_observe_payment(p_order,p_intent,p_collected,p_refunded,p_fee,p_dispute);
 -- Preserve a strictly advancing version even for transactions with the same start time.
 update public.spry_financial_observations set observed_at=greatest(clock_timestamp(),coalesce(actual_at + interval '1 microsecond',clock_timestamp())) where order_id=p_order;
 return true;
end $$;
revoke all on function public.spry_observe_payment_if_current(uuid,text,bigint,bigint,bigint,text,timestamptz) from public,anon,authenticated;
grant execute on function public.spry_observe_payment_if_current(uuid,text,bigint,bigint,bigint,text,timestamptz) to service_role;
commit;
