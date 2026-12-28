-- Rollback-only check of checkout-amount-mismatch.sql against the real tables and payment function.
-- No provider calls; nothing is kept.
begin;
do $$
declare
  u uuid:=gen_random_uuid(); c uuid; o uuid; o2 uuid; o3 uuid; o4 uuid; t uuid; seq integer; n integer; r jsonb; v text;
  em text:='amount-smoke-'||replace(u::text,'-','')||'@example.invalid';
  run text:=replace(u::text,'-',''); body text:='SYNTHETIC ROLLBACK ONLY agreement body for the amount smoke.';
  a text; b text; x text; y text;
begin
 a:='cs_live_amountA'||run; b:='cs_live_amountB'||run; x:='cs_live_amountC'||run; y:='cs_live_amountD'||run;
 insert into auth.users(id,email,email_confirmed_at) values(u,em,now());
 c:=public.spry_capture(gen_random_uuid(),em,'TEST amount smoke','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount,stripe_session) values(c,'assessment',150000,a) returning id into o;
 select coalesce(max(version),0)+1 into seq from public.spry_agreement_templates where kind='assessment';
 insert into public.spry_agreement_templates(kind,version,body,body_hash,published_by,counsel_reference)
  values('assessment',seq,body,encode(sha256(convert_to(body,'UTF8')),'hex'),u,'SYNTHETIC ROLLBACK ONLY') returning id into t;
 if not public.spry_accept_agreement(o,t,null,'TEST amount smoke',em,'') then raise exception 'SMOKE agreement rejected'; end if;

 -- The race: the order took GIFT150 while the buyer's page was still the 150000 one, and they paid that page.
 update public.spry_orders set amount=135000,referral_code='GIFT150' where id=o;
 v:=public.spry_settle_checkout_amount(o,a,150000,null,'pi_amountSmoke1');
 if v<>'settled' then raise exception 'SMOKE a paid full price answered %',v; end if;
 if not exists(select 1 from public.spry_orders where id=o and amount=150000 and referral_code is null and stripe_session=a and status='pending')
  then raise exception 'SMOKE the order did not take the price paid'; end if;
 select count(*) into n from public.spry_payment_exceptions where order_id=o and event_type='checkout.amount_mismatch'
  and note='paid 150000 cents; order showed 135000 cents; order went ahead at the amount paid';
 if n<>1 then raise exception 'SMOKE % mismatch records',n; end if;
 select count(*) into n from public.spry_wl_notifications where category='payment_exception' and target=o;
 if n<>1 then raise exception 'SMOKE the founder has % notices',n; end if;
 v:=public.spry_settle_checkout_amount(o,a,150000,null,'pi_amountSmoke1');
 if v<>'matched' then raise exception 'SMOKE a replay answered %',v; end if;
 select count(*) into n from public.spry_wl_notifications where category='payment_exception' and target=o;
 if n<>1 then raise exception 'SMOKE a replay alerted again'; end if;
 r:=public.spry_apply_p0_checkout_event(o,a,150000,em,'pi_amountSmoke1','evt_amountSmoke'||run);
 if r->>'state'<>'applied' then raise exception 'SMOKE the settled payment was not applied: %',r; end if;
 if not exists(select 1 from public.spry_orders where id=o and status='paid') then raise exception 'SMOKE order not paid'; end if;

 -- An amount nobody sells: recorded once for a person, the order unchanged.
 insert into public.spry_contacts(email,name,source) values('amount-smoke2-'||run||'@example.invalid','TEST amount smoke','smoke') returning id into c;
 insert into public.spry_orders(contact_id,kind,amount,stripe_session) values(c,'assessment',150000,b) returning id into o2;
 v:=public.spry_settle_checkout_amount(o2,b,99900,null,'pi_amountSmoke2');
 if v<>'recorded' then raise exception 'SMOKE an unknown amount answered %',v; end if;
 v:=public.spry_settle_checkout_amount(o2,b,99900,null,'pi_amountSmoke2');
 if v<>'recorded' then raise exception 'SMOKE a replayed unknown amount answered %',v; end if;
 if not exists(select 1 from public.spry_orders where id=o2 and amount=150000 and status='pending') then raise exception 'SMOKE an unknown amount changed the order'; end if;
 select count(*) into n from public.spry_wl_notifications where category='payment_exception' and target=o2;
 if n<>1 then raise exception 'SMOKE unknown amount notices: %',n; end if;

 -- A link already replaced never takes the order back.
 insert into public.spry_contacts(email,name,source) values('amount-smoke3-'||run||'@example.invalid','TEST amount smoke','smoke') returning id into c;
 insert into public.spry_orders(contact_id,kind,amount,referral_code,stripe_session) values(c,'assessment',135000,'GIFT150',y) returning id into o3;
 insert into public.spry_checkout_rotations(order_id,attempt_id,previous_session,next_session) values(o3,gen_random_uuid(),x,y);
 v:=public.spry_settle_checkout_amount(o3,x,150000,null,'pi_amountSmoke3');
 if v<>'recorded' then raise exception 'SMOKE a replaced link answered %',v; end if;
 if not exists(select 1 from public.spry_orders where id=o3 and amount=135000 and stripe_session=y) then raise exception 'SMOKE a replaced link changed the order'; end if;

 -- A replacement that was never bound is finished by the session that was paid, so the payment can apply.
 insert into public.spry_contacts(email,name,source) values('amount-smoke4-'||run||'@example.invalid','TEST amount smoke','smoke') returning id into c;
 insert into public.spry_orders(contact_id,kind,amount,referral_code,stripe_session) values(c,'assessment',135000,'GIFT150',x||'old') returning id into o4;
 insert into public.spry_checkout_rotations(order_id,attempt_id,previous_session) values(o4,gen_random_uuid(),x||'old');
 v:=public.spry_settle_checkout_amount(o4,y||'new',150000,null,'pi_amountSmoke4');
 if v<>'settled' then raise exception 'SMOKE a half-finished rotation answered %',v; end if;
 if not exists(select 1 from public.spry_checkout_rotations where order_id=o4 and next_session=y||'new') then raise exception 'SMOKE rotation left unresolved'; end if;

 if has_function_privilege('anon','public.spry_settle_checkout_amount(uuid,text,integer,text,text)','execute')
  or has_function_privilege('authenticated','public.spry_settle_checkout_amount(uuid,text,integer,text,text)','execute')
  then raise exception 'SMOKE a buyer can call the settlement function'; end if;
end $$;
rollback;
