-- Disposable DB only, roll back fixtures.
begin;
do $$ declare a jsonb;b jsonb; cid uuid:=gen_random_uuid(); oid uuid:=gen_random_uuid(); actor uuid:=gen_random_uuid(); wid uuid:=gen_random_uuid(); intent text:='pi_P3Lean'||replace(oid::text,'-',''); r jsonb;begin
 if has_function_privilege('anon','public.spry_p3_measurement_summary()','EXECUTE') or has_function_privilege('authenticated','public.spry_p3_measurement_summary()','EXECUTE') then raise exception 'private summary exposed';end if;
 a:=public.spry_p3_measurement_summary();
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values(actor,'authenticated','authenticated',actor::text||'@example.invalid',now(),now(),now());
 insert into public.spry_founders(user_id) values(actor);insert into public.spry_blueprint_owners(user_id) values(actor);
 insert into public.spry_contacts(id,email,name,stage,source) values(cid,cid::text||'@example.invalid','Lean finance fixture','new_inquiry','fixture');
 insert into public.spry_contact_events(id,contact_id,kind,payload) values(gen_random_uuid(),cid,'profile','{}'),(gen_random_uuid(),cid,'inquiry','{}');
 insert into public.spry_orders(id,contact_id,kind,amount,status,stripe_session,stripe_payment_intent,paid_at) values(oid,cid,'assessment',150000,'paid','cs_live_P3Lean'||replace(oid::text,'-',''),intent,now());
 insert into public.spry_financial_observations(order_id,intent_id,collected_cents,refunded_cents,fee_cents,dispute_state,currency) values(oid,intent,150000,10000,4500,'none','usd');
 if not public.spry_p3_record_order_cost(gen_random_uuid(),actor,oid,35500,'fixture',null) then raise exception 'cost fixture failed';end if;
 b:=public.spry_p3_measurement_summary();if (b->>'qualified_contacts_30d')::bigint<>(a->>'qualified_contacts_30d')::bigint+1 then raise exception 'qualification dedup failed';end if;
 select x into r from jsonb_array_elements(b->'matched_orders') x where x->>'order_id'=oid::text;
 if r is null or (r->>'gross_margin_pct')::numeric<>66.67 or (r->>'margin_pct')::numeric<>73.80 or r->'metered_microusd' is distinct from 'null'::jsonb then raise exception 'margin or unmeasured cost mismatch: %',r;end if;
end $$;
rollback;
