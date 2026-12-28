-- Rollback-only regression for payment-notice-per-event.sql: every payment event on one order queues its own
-- notice, and every other category keeps the key it had. No provider calls; nothing is kept.
begin;
do $$
declare c uuid; o uuid; n integer; hold text:='evt_smokehold'||replace(gen_random_uuid()::text,'-',''); refund text:='evt_smokerefund'||replace(gen_random_uuid()::text,'-','');
begin
 insert into public.spry_contacts(email,name,source) values('notice-smoke-'||gen_random_uuid()||'@example.invalid','TEST notice smoke','smoke') returning id into c;
 insert into public.spry_orders(contact_id,kind,amount,stripe_session) values(c,'assessment',150000,'cs_live_noticeSmoke'||replace(gen_random_uuid()::text,'-','')) returning id into o;
 insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id) values(hold,'checkout.rotation_paid_hold','cs_smoke','pi_noticeSmoke',o);
 insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id) values(refund,'charge.refunded','ch_smoke','pi_noticeSmoke',o);
 select count(*) into n from public.spry_wl_notifications where category='payment_exception' and target=o;
 if n<>2 then raise exception 'SMOKE two payment events on one order queued % notices',n; end if;
 select count(*) into n from public.spry_wl_notifications where category='payment_exception' and target=o
  and event_key in ('spry_payment_exceptions:'||hold||':payment_exception:','spry_payment_exceptions:'||refund||':payment_exception:');
 if n<>2 then raise exception 'SMOKE payment notices are not keyed by their event'; end if;
 -- The same event delivered again records nothing and alerts nobody.
 insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id) values(refund,'charge.refunded','ch_smoke','pi_noticeSmoke',o) on conflict(event_id) do nothing;
 select count(*) into n from public.spry_wl_notifications where category='payment_exception' and target=o;
 if n<>2 then raise exception 'SMOKE a repeated delivery queued another notice'; end if;
 -- Another category, same function: its key is still built from the order.
 update public.spry_orders set status='paid',paid_at=now() where id=o;
 if not exists(select 1 from public.spry_wl_notifications where event_key='spry_orders:'||o::text||':assessment_paid:' and category='assessment_paid' and target=o) then raise exception 'SMOKE a paid order''s notice changed'; end if;
end $$;
rollback;
