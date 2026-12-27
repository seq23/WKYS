-- Rollback-only regression for expired-checkout rotation: calls the real reserve and bind functions.
-- A link is replaced only for the pending order that owns it, once per expired session. No provider calls.
begin;
do $$
declare c uuid; o uuid; other uuid; a jsonb; again jsonb; next jsonb; attempt uuid;
 old text:='cs_live_smokeold'||replace(gen_random_uuid()::text,'-','');
 new text:='cs_live_smokenew'||replace(gen_random_uuid()::text,'-','');
 third text:='cs_live_smokethird'||replace(gen_random_uuid()::text,'-','');
 other_old text:='cs_live_smokeother'||replace(gen_random_uuid()::text,'-','');
begin
 c:=public.spry_capture(gen_random_uuid(),'rotation-'||gen_random_uuid()||'@example.invalid','TEST Rotation','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount,stripe_session) values(c,'assessment',150000,old) returning id into o;
 c:=public.spry_capture(gen_random_uuid(),'rotation-'||gen_random_uuid()||'@example.invalid','TEST Rotation','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount,stripe_session) values(c,'assessment',150000,other_old) returning id into other;

 -- Only the session the order holds now can be rotated.
 begin
  perform public.spry_reserve_checkout_rotation(o,other_old);
  raise exception 'SMOKE reserved a session the order does not hold';
 exception when raise_exception then if sqlerrm<>'order changed' then raise; end if; end;

 -- Two taps reserve one attempt, so Stripe sees one idempotency key.
 a:=public.spry_reserve_checkout_rotation(o,old);
 again:=public.spry_reserve_checkout_rotation(o,old);
 attempt:=(a->>'attempt_id')::uuid;
 if attempt is null or again->>'attempt_id' is distinct from a->>'attempt_id'
  or (select count(*) from public.spry_checkout_rotations where order_id=o)<>1 then raise exception 'SMOKE two reservations for one expired session'; end if;

 -- The attempt is reusable for exactly 23 hours (inside Stripe's idempotency window), never after.
 update public.spry_checkout_rotations set created_at=now()-interval '23 hours' where attempt_id=attempt;
 perform public.spry_reserve_checkout_rotation(o,old);
 update public.spry_checkout_rotations set created_at=now()-interval '23 hours 1 second' where attempt_id=attempt;
 begin
  perform public.spry_reserve_checkout_rotation(o,old);
  raise exception 'SMOKE reused an attempt older than 23 hours';
 exception when raise_exception then if sqlerrm<>'rotation needs reconciliation' then raise; end if; end;
 update public.spry_checkout_rotations set created_at=now() where attempt_id=attempt;

 -- Another order cannot use this attempt, and an unknown attempt binds nothing.
 if public.spry_bind_checkout_rotation(other,attempt,new) is not false
  or public.spry_bind_checkout_rotation(o,gen_random_uuid(),new) is not false
  or (select stripe_session from public.spry_orders where id=o) is distinct from old
  or (select stripe_session from public.spry_orders where id=other) is distinct from other_old then raise exception 'SMOKE bound across orders'; end if;

 -- Bind once; the same answer again is still true, a different session is refused.
 if public.spry_bind_checkout_rotation(o,attempt,new) is not true
  or public.spry_bind_checkout_rotation(o,attempt,new) is not true then raise exception 'SMOKE bind refused'; end if;
 if public.spry_bind_checkout_rotation(o,attempt,third) is not false
  or (select stripe_session from public.spry_orders where id=o) is distinct from new
  or (select amount from public.spry_orders where id=o)<>150000 then raise exception 'SMOKE rebound a used attempt or changed the price'; end if;
 begin
  perform public.spry_reserve_checkout_rotation(o,old);
  raise exception 'SMOKE rotated a replaced session again';
 exception when raise_exception then if sqlerrm<>'order changed' then raise; end if; end;

 -- A second expiry gets its own attempt.
 next:=public.spry_reserve_checkout_rotation(o,new);
 if next->>'attempt_id' is not distinct from a->>'attempt_id' then raise exception 'SMOKE second expiry reused the first attempt'; end if;

 -- Paid or refunded: nothing is reserved and nothing is bound.
 foreach third in array array['paid','refunded'] loop
  update public.spry_orders set status=third where id=o;
  if public.spry_bind_checkout_rotation(o,(next->>'attempt_id')::uuid,'cs_live_smokelate') is not false
   or (select stripe_session from public.spry_orders where id=o) is distinct from new then raise exception 'SMOKE bound a % order',third; end if;
  begin
   perform public.spry_reserve_checkout_rotation(o,new);
   raise exception 'SMOKE reserved on a % order',third;
  exception when raise_exception then if sqlerrm<>'order changed' then raise; end if; end;
 end loop;

 if has_function_privilege('anon','public.spry_reserve_checkout_rotation(uuid,text)','execute')
  or has_function_privilege('authenticated','public.spry_bind_checkout_rotation(uuid,uuid,text)','execute') then raise exception 'SMOKE rotation is open to the browser'; end if;
end $$;
rollback;
