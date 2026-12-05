-- Disposable only. No real payments, emails or user accounts are created.
begin;
do $$ declare a jsonb;b jsonb; cid uuid:=gen_random_uuid(); oid uuid:=gen_random_uuid();begin
 if has_function_privilege('anon','public.spry_p3_measurement_summary()','EXECUTE') or has_function_privilege('authenticated','public.spry_p3_rate(uuid,uuid,integer)','EXECUTE') or has_table_privilege('authenticated','public.spry_p3_feedback','SELECT') or has_table_privilege('service_role','public.spry_p3_monthly_evidence','UPDATE') or has_table_privilege('authenticated','public.spry_p3_routable','SELECT') then raise exception 'measurement privacy boundary failed';end if;
 if public.spry_p3_rate(gen_random_uuid(),gen_random_uuid(),5) or public.spry_p3_assign(gen_random_uuid(),gen_random_uuid(),'assessment_exception','unknown',null,null) or public.spry_p3_record_month(gen_random_uuid(),gen_random_uuid(),date '2025-01-01','fixture',100,100,0,0,0,null,null,null) then raise exception 'untrusted actor accepted';end if;
 a:=public.spry_p3_measurement_summary();
 insert into public.spry_contacts(id,email,name,stage,source) values(cid,'p3-measurement-'||cid::text||'@example.invalid','Measurement fixture','new_inquiry','fixture');
 insert into public.spry_orders(id,contact_id,kind,amount,status,stripe_session,paid_at) values(oid,cid,'assessment',150000,'paid','cs_live_Measure'||replace(cid::text,'-',''),now());
 b:=public.spry_p3_measurement_summary();
 if (b->'net'->>'orders')::bigint<>(a->'net'->>'orders')::bigint+1 or b->'net'->'net_cents' is distinct from 'null'::jsonb then raise exception 'missing financial receipt must make net unknown';end if;
 if b->'ratings' is distinct from a->'ratings' or b->'touches' is distinct from a->'touches' then raise exception 'unpublished order counted as delivered';end if;
 if public.spry_p3_feedback_eligible(gen_random_uuid(),gen_random_uuid()) then raise exception 'foreign customer eligible';end if;
end $$;
rollback;
