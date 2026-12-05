-- Disposable only. No real provider, user or payment operation.
begin;
do $$ declare actor uuid:=gen_random_uuid(); cid uuid:=gen_random_uuid(); oid uuid:=gen_random_uuid(); receipt uuid:=gen_random_uuid(); correction uuid:=gen_random_uuid(); intent text:='pi_P3Fixture'||replace(oid::text,'-',''); evt text:='evt_P3Fixture'||replace(oid::text,'-',''); a jsonb; b jsonb; row_data jsonb; begin
 if has_table_privilege('authenticated','public.spry_p3_order_cost_evidence','SELECT') or has_table_privilege('service_role','public.spry_p3_order_cost_evidence','UPDATE') or has_function_privilege('anon','public.spry_p3_record_order_cost(uuid,uuid,uuid,bigint,text,uuid)','EXECUTE') then raise exception 'order cost permission boundary';end if;
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values(actor,'authenticated','authenticated',actor::text||'@example.invalid',now(),now(),now());
 insert into public.spry_founders(user_id) values(actor);
 insert into public.spry_blueprint_owners(user_id) values(actor);
 a:=public.spry_p3_measurement_summary();
 insert into public.spry_contacts(id,email,name,stage,source) values(cid,cid::text||'@example.invalid','P3 economics fixture','new_inquiry','fixture');
 insert into public.spry_orders(id,contact_id,kind,amount,status,stripe_session,stripe_payment_intent,paid_at) values(oid,cid,'assessment',150000,'paid','cs_live_P3Fixture'||replace(oid::text,'-',''),intent,now());
 insert into public.spry_financial_observations(order_id,intent_id,collected_cents,refunded_cents,fee_cents,dispute_state,currency) values(oid,intent,150000,10000,4500,'none','usd');
 if public.spry_p3_record_order_cost(receipt,gen_random_uuid(),oid,35500,'fixture',null) then raise exception 'nonowner accepted';end if;
 if not public.spry_p3_record_order_cost(receipt,actor,oid,35500,'fixture',null) or not public.spry_p3_record_order_cost(receipt,actor,oid,35500,'fixture',null) or public.spry_p3_record_order_cost(correction,actor,oid,1,'fixture',null) then raise exception 'order cost idempotency/stale correction failed';end if;
 b:=public.spry_p3_measurement_summary();
 select x into row_data from jsonb_array_elements(b->'matched_orders') x where x->>'order_id'=oid::text;
 if row_data is null or (row_data->>'observed_net_cents')::bigint<>135500 or (row_data->>'contribution_cents')::bigint<>100000 or (row_data->>'margin_pct')::numeric<>73.80 then raise exception 'matched order math failed: %',row_data;end if;
 if (b->'net'->>'covered')::bigint<>(a->'net'->>'covered')::bigint+1 then raise exception 'fresh coverage missing';end if;
 insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id) values(evt,'charge.refunded','ch_fixture',intent,oid);
 b:=public.spry_p3_measurement_summary();
 select x into row_data from jsonb_array_elements(b->'matched_orders') x where x->>'order_id'=oid::text;
 if row_data->'observed_net_cents' is distinct from 'null'::jsonb or row_data->'contribution_cents' is distinct from 'null'::jsonb or b->'net'->'net_cents' is distinct from 'null'::jsonb or b->'net'->'refunded_order_pct' is distinct from 'null'::jsonb then raise exception 'dirty financial receipt counted';end if;
 if (b->'net'->>'refund_events_30d')::bigint<>(a->'net'->>'refund_events_30d')::bigint+1 then raise exception 'refund receipt not counted';end if;
 if not public.spry_p3_assign(gen_random_uuid(),actor,'payment_exception',evt,actor,null) then raise exception 'existing founder routing failed';end if;
 if not public.spry_p3_record_order_cost(correction,actor,oid,36000,'fixture corrected',receipt) then raise exception 'cost correction failed';end if;
 if (select count(*) from public.spry_p3_order_cost_evidence where order_id=oid)<>2 then raise exception 'history not preserved';end if;
end $$;
rollback;
