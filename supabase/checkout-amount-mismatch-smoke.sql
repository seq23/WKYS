-- Rollback-only check of checkout-amount-mismatch.sql against the real tables, triggers and payment function.
-- Every state is reached the way the site reaches it. No provider calls; nothing is kept.
begin;
create function pg_temp.smoke_refuse() returns trigger language plpgsql as $f$ begin raise exception 'SMOKE rule refuses'; end $f$;
do $$
declare
  u uuid:=gen_random_uuid(); c uuid; o uuid; o2 uuid; o3 uuid; o4 uuid; t uuid; seq integer; n integer; r jsonb; v text;
  em text:='amount-smoke-'||replace(u::text,'-','')||'@example.invalid';
  run text:=replace(u::text,'-',''); body text:='SYNTHETIC ROLLBACK ONLY agreement body for the amount smoke.';
  hash text:=encode(sha256(convert_to('TEST smoke recovery','UTF8')),'hex');
  a text; b text; x text; y text; d text;
begin
 a:='cs_live_amountA'||run; b:='cs_live_amountB'||run; x:='cs_live_amountC'||run; y:='cs_live_amountD'||run; d:='cs_live_amountE'||run;
 insert into auth.users(id,email,email_confirmed_at) values(u,em,now());
 c:=public.spry_capture(gen_random_uuid(),em,'TEST amount smoke','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount,checkout_recovery_hash) values(c,'assessment',150000,hash) returning id into o;
 select coalesce(max(version),0)+1 into seq from public.spry_agreement_templates where kind='assessment';
 insert into public.spry_agreement_templates(kind,version,body,body_hash,published_by,counsel_reference)
  values('assessment',seq,body,encode(sha256(convert_to(body,'UTF8')),'hex'),u,'SYNTHETIC ROLLBACK ONLY') returning id into t;
 if not public.spry_accept_agreement(o,t,null,'TEST amount smoke',em,'') then raise exception 'SMOKE agreement rejected'; end if;

 -- The race: a second tap adds GIFT150 while the first tap is still binding its $1,500 page, and the buyer pays it.
 if not public.spry_bind_public_promo_code(o,'GIFT150',hash) then raise exception 'SMOKE GIFT150 did not bind'; end if;
 update public.spry_orders set stripe_session=a where id=o;
 begin
  perform public.spry_apply_p0_checkout_event(o,a,150000,em,'pi_amountSmoke1','evt_amountSmoke'||run);
  raise exception 'SMOKE the payment function took a price the order does not show';
 exception when raise_exception then if sqlerrm not like '%payment mismatch%' then raise; end if; end;

 -- Nobody but the settle function may move the amount: not with no setting, not with the setting and no record.
 begin update public.spry_orders set amount=150000 where id=o; raise exception 'SMOKE a direct amount change was allowed';
 exception when raise_exception then if sqlerrm not like 'immutable order%' then raise; end if; end;
 perform set_config('spry.settle_session',a,true);
 begin update public.spry_orders set amount=150000 where id=o; raise exception 'SMOKE the setting alone allowed a change';
 exception when raise_exception then if sqlerrm not like 'immutable order%' then raise; end if; end;
 perform set_config('spry.settle_session','',true);

 v:=public.spry_settle_checkout_amount(o,a,150000,null,'pi_amountSmoke1');
 if v<>'settled' then raise exception 'SMOKE a paid full price answered %',v; end if;
 if not exists(select 1 from public.spry_orders where id=o and amount=150000 and referral_code is null and stripe_session=a and status='pending')
  then raise exception 'SMOKE the order did not take the price paid'; end if;
 if coalesce(current_setting('spry.settle_session',true),'')<>'' then raise exception 'SMOKE the settle setting was left on'; end if;
 -- With the record now present, the setting must still name this very session and a price on sale.
 begin update public.spry_orders set amount=135000 where id=o; raise exception 'SMOKE a change after settling was allowed';
 exception when raise_exception then if sqlerrm not like 'immutable order%' then raise; end if; end;
 perform set_config('spry.settle_session',b,true);
 begin update public.spry_orders set amount=135000 where id=o; raise exception 'SMOKE another session''s setting allowed a change';
 exception when raise_exception then if sqlerrm not like 'immutable order%' then raise; end if; end;
 perform set_config('spry.settle_session',a,true);
 begin update public.spry_orders set amount=99900 where id=o; raise exception 'SMOKE an amount nobody sells was allowed';
 exception when raise_exception then if sqlerrm not like 'immutable order%' then raise; end if; end;
 perform set_config('spry.settle_session','',true);
 select count(*) into n from public.spry_payment_exceptions where order_id=o and event_type='checkout.amount_mismatch'
  and note='paid 150000 cents; order showed 135000 cents; order went ahead at the amount paid';
 if n<>1 then raise exception 'SMOKE % mismatch records',n; end if;
 select count(*) into n from public.spry_wl_notifications where category='payment_exception' and target=o;
 if n<>1 then raise exception 'SMOKE the founder has % notices',n; end if;

 -- The customer who paid gets access, the true amount is on the order, and a replay tells the founder nothing new.
 r:=public.spry_apply_p0_checkout_event(o,a,150000,em,'pi_amountSmoke1','evt_amountSmoke'||run);
 if r->>'state' is distinct from 'applied' then raise exception 'SMOKE the settled payment was not applied: %',r; end if;
 if not exists(select 1 from public.spry_orders where id=o and status='paid' and amount=150000) then raise exception 'SMOKE order not paid'; end if;
 if not exists(select 1 from public.spry_contacts where id=c and client_id is not null) then raise exception 'SMOKE the buyer got no workspace'; end if;
 v:=public.spry_settle_checkout_amount(o,a,150000,null,'pi_amountSmoke1');
 select count(*) into n from public.spry_wl_notifications where category='payment_exception' and target=o;
 if n<>1 then raise exception 'SMOKE a replay alerted again'; end if;
 -- A paid order cannot be re-priced, even with the record and the setting.
 perform set_config('spry.settle_session',a,true);
 begin update public.spry_orders set amount=135000 where id=o; raise exception 'SMOKE a paid order was re-priced';
 exception when raise_exception then if sqlerrm not like '%immutable%' then raise; end if; end;
 perform set_config('spry.settle_session','',true);

 -- The other way round: $1,350 paid with GIFT150 on an order that shows $1,500.
 c:=public.spry_capture(gen_random_uuid(),'amount-smoke2-'||run||'@example.invalid','TEST amount smoke','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount,stripe_session,checkout_recovery_hash) values(c,'assessment',150000,b,hash) returning id into o2;
 if not public.spry_accept_agreement(o2,t,null,'TEST amount smoke','amount-smoke2-'||run||'@example.invalid','') then raise exception 'SMOKE agreement 2 rejected'; end if;
 v:=public.spry_settle_checkout_amount(o2,b,135000,'GIFT150','pi_amountSmoke2');
 if v<>'settled' then raise exception 'SMOKE a paid gift price answered %',v; end if;
 r:=public.spry_apply_p0_checkout_event(o2,b,135000,'amount-smoke2-'||run||'@example.invalid','pi_amountSmoke2','evt_amountSmoke2'||run);
 if r->>'state' is distinct from 'applied' or not exists(select 1 from public.spry_orders where id=o2 and status='paid' and amount=135000 and referral_code='GIFT150')
  then raise exception 'SMOKE the gift payment was not applied: %',r; end if;

 -- The rule still refuses a price with no code behind it, and the retired code, on an order with no page yet.
 insert into public.spry_contacts(email,name,source) values('amount-smoke3-'||run||'@example.invalid','TEST amount smoke','smoke') returning id into c;
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o3;
 begin update public.spry_orders set amount=135000 where id=o3; raise exception 'SMOKE a discount with no code was allowed';
 exception when raise_exception then if sqlerrm not like 'immutable order%' then raise; end if; end;
 begin update public.spry_orders set amount=140000,referral_code='CHARLESTON100' where id=o3; raise exception 'SMOKE the retired code changed a price';
 exception when raise_exception then if sqlerrm not like 'immutable order%' then raise; end if; end;

 -- An amount nobody sells: recorded once for a person, the order unchanged.
 update public.spry_orders set stripe_session=d where id=o3;
 v:=public.spry_settle_checkout_amount(o3,d,99900,null,'pi_amountSmoke3');
 if v<>'recorded' then raise exception 'SMOKE an unknown amount answered %',v; end if;
 v:=public.spry_settle_checkout_amount(o3,d,99900,null,'pi_amountSmoke3');
 if not exists(select 1 from public.spry_orders where id=o3 and amount=150000 and status='pending') then raise exception 'SMOKE an unknown amount changed the order'; end if;
 select count(*) into n from public.spry_wl_notifications where category='payment_exception' and target=o3;
 if n<>1 then raise exception 'SMOKE unknown amount notices: %',n; end if;

 -- A link already replaced never takes the order back.
 insert into public.spry_contacts(email,name,source) values('amount-smoke4-'||run||'@example.invalid','TEST amount smoke','smoke') returning id into c;
 insert into public.spry_orders(contact_id,kind,amount,referral_code,stripe_session) values(c,'assessment',135000,'GIFT150',y) returning id into o4;
 insert into public.spry_checkout_rotations(order_id,attempt_id,previous_session,next_session) values(o4,gen_random_uuid(),x,y);
 v:=public.spry_settle_checkout_amount(o4,x,150000,null,'pi_amountSmoke4');
 if v<>'recorded' then raise exception 'SMOKE a replaced link answered %',v; end if;
 if not exists(select 1 from public.spry_orders where id=o4 and amount=135000 and stripe_session=y) then raise exception 'SMOKE a replaced link changed the order'; end if;

 -- A replacement that was never bound is finished by the session that was paid, so the payment can apply.
 insert into public.spry_contacts(email,name,source) values('amount-smoke5-'||run||'@example.invalid','TEST amount smoke','smoke') returning id into c;
 insert into public.spry_orders(contact_id,kind,amount,referral_code,stripe_session) values(c,'assessment',135000,'GIFT150',x||'old') returning id into o4;
 insert into public.spry_checkout_rotations(order_id,attempt_id,previous_session) values(o4,gen_random_uuid(),x||'old');
 v:=public.spry_settle_checkout_amount(o4,y||'new',150000,null,'pi_amountSmoke5');
 if v<>'settled' then raise exception 'SMOKE a half-finished rotation answered %',v; end if;
 if not exists(select 1 from public.spry_checkout_rotations where order_id=o4 and next_session=y||'new') then raise exception 'SMOKE rotation left unresolved'; end if;

 -- If any order rule refuses the change, the money is still recorded and the founder told; the order is untouched.
 insert into public.spry_contacts(email,name,source) values('amount-smoke6-'||run||'@example.invalid','TEST amount smoke','smoke') returning id into c;
 insert into public.spry_orders(contact_id,kind,amount,referral_code,stripe_session) values(c,'assessment',135000,'GIFT150',x||'held') returning id into o4;
 execute 'create trigger zz_smoke_refuse before update on public.spry_orders for each row when (new.amount is distinct from old.amount) execute function pg_temp.smoke_refuse()';
 v:=public.spry_settle_checkout_amount(o4,x||'held',150000,null,'pi_amountSmoke6');
 execute 'drop trigger zz_smoke_refuse on public.spry_orders';
 if v<>'recorded' then raise exception 'SMOKE a refused settlement answered %',v; end if;
 select count(*) into n from public.spry_payment_exceptions where order_id=o4 and event_type='checkout.amount_mismatch'
  and note='paid 150000 cents; order showed 135000 cents; order not changed, needs a person';
 if n<>1 then raise exception 'SMOKE a refused settlement left % records',n; end if;
 select count(*) into n from public.spry_wl_notifications where category='payment_exception' and target=o4;
 if n<>1 then raise exception 'SMOKE a refused settlement left % notices',n; end if;

 if has_function_privilege('anon','public.spry_settle_checkout_amount(uuid,text,integer,text,text)','execute')
  or has_function_privilege('authenticated','public.spry_settle_checkout_amount(uuid,text,integer,text,text)','execute')
  then raise exception 'SMOKE a buyer can call the settlement function'; end if;
end $$;
rollback;
