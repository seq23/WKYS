-- Rollback-only check of paid-order-refused.sql against the real tables, triggers and payment function.
-- Every refusal is raised by the payment function itself. No provider calls; nothing is kept.
begin;
do $$
declare
  u uuid:=gen_random_uuid(); c uuid; c2 uuid; o uuid; o2 uuid; o3 uuid; t uuid; seq integer; n integer; r jsonb; v text; why text;
  run text:=replace(u::text,'-','');
  em text:='refused-smoke-'||replace(u::text,'-','')||'@example.invalid';
  em2 text:='refused-smoke2-'||replace(u::text,'-','')||'@example.invalid';
  body text:='SYNTHETIC ROLLBACK ONLY agreement body for the refused payment smoke.';
  hash text:=encode(sha256(convert_to('TEST smoke recovery','UTF8')),'hex');
  a text; b text; d text; e text;
begin
 a:='cs_live_refusedA'||run; b:='cs_live_refusedB'||run; d:='cs_live_refusedD'||run; e:='cs_live_refusedE'||run;
 insert into auth.users(id,email,email_confirmed_at) values(u,em,now());
 c:=public.spry_capture(gen_random_uuid(),em,'TEST refused smoke','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount,stripe_session,checkout_recovery_hash) values(c,'assessment',150000,a,hash) returning id into o;
 select coalesce(max(version),0)+1 into seq from public.spry_agreement_templates where kind='assessment';
 insert into public.spry_agreement_templates(kind,version,body,body_hash,published_by,counsel_reference)
  values('assessment',seq,body,encode(sha256(convert_to(body,'UTF8')),'hex'),u,'SYNTHETIC ROLLBACK ONLY') returning id into t;
 if not public.spry_accept_agreement(o,t,null,'TEST refused smoke',em,'') then raise exception 'SMOKE agreement rejected'; end if;

 -- Paid from another email: the payment function refuses, and the money is recorded once with one notice.
 begin
  perform public.spry_apply_p0_checkout_event(o,a,150000,'refused-other-'||run||'@example.invalid','pi_refusedSmoke1','evt_refusedSmoke1'||run);
  raise exception 'SMOKE another email was fulfilled';
 exception when raise_exception then if sqlerrm<>'Blueprint purchaser mismatch' then raise; end if; why:=sqlerrm; end;
 v:=public.spry_record_refused_payment(o,a,150000,'pi_refusedSmoke1',why);
 if v<>'recorded' then raise exception 'SMOKE a refused payment answered %',v; end if;
 v:=public.spry_record_refused_payment(o,a,150000,'pi_refusedSmoke1',why);
 select count(*) into n from public.spry_payment_exceptions where provider_object=a and event_type='checkout.paid_refused'
  and order_id=o and state='open' and note='paid 150000 cents; order not fulfilled; reason: Blueprint purchaser mismatch';
 if n<>1 then raise exception 'SMOKE % refusal records',n; end if;
 select count(*) into n from public.spry_wl_notifications where category='payment_exception' and target=o;
 if n<>1 then raise exception 'SMOKE the founder has % notices',n; end if;
 if not exists(select 1 from public.spry_orders where id=o and status='pending' and amount=150000 and stripe_session=a)
  then raise exception 'SMOKE recording a refusal changed the order'; end if;

 -- A full refund ends the hold, and a replay of the payment does not reopen it.
 perform public.spry_record_payment_exception('evt_refusedRefund1'||run,'charge.refunded','ch_refused1'||run,'pi_refusedSmoke1',null);
 perform public.spry_close_refunded_payment('pi_refusedSmoke1');
 v:=public.spry_record_refused_payment(o,a,150000,'pi_refusedSmoke1',why);
 select count(*) into n from public.spry_payment_exceptions where provider_object=a and event_type='checkout.paid_refused'
  and state='reviewed' and note like '%fully refunded in Stripe';
 if n<>1 then raise exception 'SMOKE a full refund did not end the hold'; end if;

 -- The refund first, the refusal after: recorded already closed.
 c2:=public.spry_capture(gen_random_uuid(),em2,'TEST refused smoke','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount,stripe_session,checkout_recovery_hash) values(c2,'assessment',150000,b,hash) returning id into o2;
 perform public.spry_record_payment_exception('evt_refusedRefund2'||run,'charge.refunded','ch_refused2'||run,'pi_refusedSmoke2',null);
 perform public.spry_close_refunded_payment('pi_refusedSmoke2');
 v:=public.spry_record_refused_payment(o2,b,150000,'pi_refusedSmoke2','Blueprint purchase agreement required');
 if v<>'recorded' or not exists(select 1 from public.spry_payment_exceptions where provider_object=b and event_type='checkout.paid_refused'
   and state='reviewed' and note like '%fully refunded in Stripe') then raise exception 'SMOKE a refunded payment holds its buyer'; end if;

 -- Refused for a missing agreement, then fulfilled by a later delivery: the record closes with the order.
 begin
  perform public.spry_apply_p0_checkout_event(o2,b,150000,em2,'pi_refusedSmoke3','evt_refusedSmoke3'||run);
  raise exception 'SMOKE an unsigned order was fulfilled';
 exception when raise_exception then if sqlerrm<>'Blueprint purchase agreement required' then raise; end if; end;
 update public.spry_orders set stripe_session=e where id=o2;
 v:=public.spry_record_refused_payment(o2,e,150000,'pi_refusedSmoke3','Blueprint purchase agreement required');
 if not public.spry_accept_agreement(o2,t,null,'TEST refused smoke',em2,'') then raise exception 'SMOKE agreement 2 rejected'; end if;
 r:=public.spry_apply_p0_checkout_event(o2,e,150000,em2,'pi_refusedSmoke3','evt_refusedSmoke3'||run);
 if r->>'state' is distinct from 'applied' then raise exception 'SMOKE the retry was not applied: %',r; end if;
 if not exists(select 1 from public.spry_payment_exceptions where provider_object=e and state='reviewed' and note like '%; fulfilled later')
  then raise exception 'SMOKE a fulfilled order still reads as refused'; end if;
 v:=public.spry_record_refused_payment(o2,e,150000,'pi_refusedSmoke3','Blueprint payment mismatch');
 if v<>'fulfilled' then raise exception 'SMOKE a fulfilled session answered %',v; end if;

 -- A second charge on the paid order is its own session and its own record.
 v:=public.spry_record_refused_payment(o2,d,150000,'pi_refusedSmoke4','Blueprint payment mismatch');
 if v<>'recorded' then raise exception 'SMOKE a second charge answered %',v; end if;

 -- A payment already held for a person is not recorded a second time.
 insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id)
  values('evt_refusedHeld'||run,'checkout.canceled_paid_hold','cs_live_refusedF'||run,'pi_refusedSmoke5',o2);
 v:=public.spry_record_refused_payment(o2,'cs_live_refusedF'||run,150000,'pi_refusedSmoke5','Blueprint payment mismatch');
 if v<>'held' or exists(select 1 from public.spry_payment_exceptions where provider_object='cs_live_refusedF'||run and event_type='checkout.paid_refused')
  then raise exception 'SMOKE a held payment was recorded twice'; end if;

 -- A price settled and then refused turns "order went ahead" into the truth, on the same single record.
 insert into public.spry_contacts(email,name,source) values('refused-smoke3-'||run||'@example.invalid','TEST refused smoke','smoke') returning id into c2;
 insert into public.spry_orders(contact_id,kind,amount,stripe_session,checkout_recovery_hash) values(c2,'assessment',150000,'cs_live_refusedG'||run,hash) returning id into o3;
 v:=public.spry_settle_checkout_amount(o3,'cs_live_refusedG'||run,135000,'GIFT150','pi_refusedSmoke6');
 if v<>'settled' then raise exception 'SMOKE a gift price answered %',v; end if;
 v:=public.spry_record_refused_payment(o3,'cs_live_refusedG'||run,135000,'pi_refusedSmoke6','Blueprint purchaser mismatch');
 select count(*) into n from public.spry_payment_exceptions where provider_object='cs_live_refusedG'||run;
 if n<>1 or not exists(select 1 from public.spry_payment_exceptions where provider_object='cs_live_refusedG'||run
   and event_type='checkout.paid_refused' and state='open') then raise exception 'SMOKE the mismatch record was not converted'; end if;
 select count(*) into n from public.spry_wl_notifications where category='payment_exception' and target=o3;
 if n<>1 then raise exception 'SMOKE the converted record has % notices',n; end if;

 if has_function_privilege('anon','public.spry_record_refused_payment(uuid,text,integer,text,text)','execute')
  or has_function_privilege('authenticated','public.spry_record_refused_payment(uuid,text,integer,text,text)','execute')
  or has_function_privilege('anon','public.spry_close_refunded_payment(text)','execute')
  or has_function_privilege('authenticated','public.spry_close_refunded_payment(text)','execute')
  then raise exception 'SMOKE a buyer can call the refusal functions'; end if;
end $$;
rollback;
