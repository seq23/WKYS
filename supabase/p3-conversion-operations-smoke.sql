-- Disposable DB only, rollback; never calls external providers.
begin;
do $$ declare a jsonb;b jsonb;d date:=(now() at time zone 'UTC')::date; cid uuid:=gen_random_uuid(); live_id uuid:=gen_random_uuid(); comp_id uuid:=gen_random_uuid(); refund_id uuid:=gen_random_uuid();begin
 if has_function_privilege('anon','public.spry_p3_conversion_summary()','EXECUTE') or has_function_privilege('authenticated','public.spry_p3_save_digest()','EXECUTE') or has_table_privilege('authenticated','public.spry_p3_daily_digest','SELECT') or has_table_privilege('service_role','public.spry_p3_daily_digest','UPDATE') then raise exception 'private digest privilege boundary failed';end if;
 a:=public.spry_p3_conversion_summary();
 insert into public.spry_contacts(id,email,name,stage,source) values(cid,'p3-fixture-'||cid::text||'@example.invalid','P3 fixture','new_inquiry','fixture');
 insert into public.spry_orders(contact_id,kind,amount,status,stripe_session,paid_at) values(cid,'assessment',150000,'pending','cs_test_P3'||replace(cid::text,'-',''),null);
 b:=public.spry_p3_conversion_summary();
 if a->'cohort' is distinct from b->'cohort' or a->'revenue'->'blueprint_gross_cents' is distinct from b->'revenue'->'blueprint_gross_cents' or (b->'revenue'->>'sandbox_orders_created_in_window')::integer<>(a->'revenue'->>'sandbox_orders_created_in_window')::integer+1 then raise exception 'sandbox contamination';end if;
 if b->'unknown'->'visitor_conversion_rate' is distinct from 'null'::jsonb then raise exception 'fabricated visitor conversion';end if;
 insert into public.spry_contacts(id,email,name,stage,source) values
 (live_id,live_id::text||'@example.invalid','P3 live fixture','new_inquiry','fixture'),
 (comp_id,comp_id::text||'@example.invalid','P3 complimentary fixture','new_inquiry','fixture'),
 (refund_id,refund_id::text||'@example.invalid','P3 refunded fixture','new_inquiry','fixture');
 insert into public.spry_orders(contact_id,kind,amount,status,stripe_session,paid_at) values
 (live_id,'assessment',150000,'paid','cs_live_P3'||replace(live_id::text,'-',''),now()),
 (refund_id,'assessment',150000,'refunded','cs_live_P3'||replace(refund_id::text,'-',''),now());
 insert into public.spry_orders(contact_id,kind,amount,status,stripe_session,blueprint_test_promotion_id,comped_at) values
 (comp_id,'assessment',150000,'comped','cs_live_P3'||replace(comp_id::text,'-',''),'promo_P3Fixture',now());
 b:=public.spry_p3_conversion_summary();
 if (b->'cohort'->>'checkout_orders')::bigint<>(a->'cohort'->>'checkout_orders')::bigint+2
 or (b->'cohort'->>'paid_orders')::bigint<>(a->'cohort'->>'paid_orders')::bigint+1
 or (b->'revenue'->>'blueprint_gross_cents')::bigint<>(a->'revenue'->>'blueprint_gross_cents')::bigint+150000
 or (b->'revenue'->>'complimentary_orders_created_in_window')::bigint<>(a->'revenue'->>'complimentary_orders_created_in_window')::bigint+1
 or (b->'revenue'->>'refunded_orders_paid_in_window')::bigint<>(a->'revenue'->>'refunded_orders_paid_in_window')::bigint+1 then raise exception 'live/comped/refunded partition invalid';end if;

 update public.spry_automation_settings set paused=true where id;
 if public.spry_p3_save_digest() then raise exception 'digest ignored pause';end if;
 if not exists(select 1 from public.spry_p3_daily_digest where day=d) then
  update public.spry_automation_settings set paused=false where id;
  if not public.spry_p3_save_digest() or public.spry_p3_save_digest() then raise exception 'digest idempotency failed';end if;
 end if;
end $$;
rollback;
