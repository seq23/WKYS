-- Synthetic transaction. No Stripe calls, invitations, customer email or persistent records.
begin;
do $$
declare c uuid; wid uuid; oid uuid; eid uuid:=gen_random_uuid(); em text:=gen_random_uuid()::text||'@example.invalid'; h text:='smoke_'||gen_random_uuid()::text; t uuid; observed timestamptz; event_version bigint; begin
 c:=public.spry_capture(eid,em,'Rollback smoke','', 'profile', '{"marketing":true}'::jsonb);
 if c is distinct from public.spry_capture(eid,em,'Rollback smoke','','profile','{}'::jsonb) then raise exception 'capture replay'; end if;
 if not public.spry_marketing_optin(c,h) then raise exception 'optin'; end if;
 if not public.spry_marketing_confirm(h,gen_random_uuid(),h||'_unsubscribe') then raise exception 'confirm'; end if;
 if (select count(*) from public.spry_marketing_jobs where contact_id=c)<>6 then raise exception 'campaign count';end if;
 if not public.spry_marketing_unsubscribe(h||'_unsubscribe') then raise exception 'unsubscribe';end if;
 if exists(select 1 from public.spry_marketing_jobs where contact_id=c and state='queued') then raise exception 'unsubscribe queue';end if;
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into oid;
 wid:=public.spry_apply_payment_v2(oid,'smoke_'||oid,150000,em,'pi_'||replace(oid::text,'-',''));
 if not exists(select 1 from public.spry_clients where id=wid and service_tier='assessment') then raise exception 'assessment tier';end if;
 if not exists(select 1 from public.spry_assessments where client_id=wid and status='intake') then raise exception 'assessment missing';end if;
 if not public.spry_observe_payment_if_current(oid,'pi_'||replace(oid::text,'-',''),150000,150000,0,'none',null) then raise exception 'initial observation rejected'; end if;
 if not exists(select 1 from public.spry_clients where id=wid and service_tier='suspended') then raise exception 'hold missing';end if;
 update public.spry_commercial_settings set auto_restore_enabled=true where id;
 if public.spry_observe_payment_if_current(oid,'pi_'||replace(oid::text,'-',''),150000,0,0,'won',null) then raise exception 'stale restoration accepted'; end if;
 if not exists(select 1 from public.spry_clients where id=wid and service_tier='suspended') then raise exception 'stale observation restored access'; end if;
 select observed_at into observed from public.spry_financial_observations where order_id=oid;
 if not public.spry_observe_payment_if_current(oid,'pi_'||replace(oid::text,'-',''),150000,0,0,'won',observed) then raise exception 'current observation rejected'; end if;
 if not exists(select 1 from public.spry_clients where id=wid and service_tier='assessment') then raise exception 'restoration failed';end if;
 -- A real receipt invalidates the prior event version even if the observation timestamp is unchanged.
 select observed_at into observed from public.spry_financial_observations where order_id=oid;
 select payment_event_version into event_version from public.spry_orders where id=oid;
 perform public.spry_record_payment_exception('evt_'||replace(eid::text,'-',''),'charge.dispute.created','dp_'||replace(eid::text,'-',''),'pi_'||replace(oid::text,'-',''),null);
 if (select payment_event_version from public.spry_orders where id=oid)<>event_version+1 then raise exception 'webhook did not invalidate observation'; end if;
 if public.spry_observe_payment_versioned(oid,'pi_'||replace(oid::text,'-',''),150000,0,0,'won',observed,event_version) then raise exception 'stale event observation accepted';end if;
 perform public.spry_record_payment_exception('evt_'||replace(eid::text,'-',''),'charge.dispute.created','dp_'||replace(eid::text,'-',''),'pi_'||replace(oid::text,'-',''),null);
 if (select payment_event_version from public.spry_orders where id=oid)<>event_version+1 then raise exception 'duplicate event invalidated observation twice';end if;
 if not public.spry_observe_payment_versioned(oid,'pi_'||replace(oid::text,'-',''),150000,0,0,'open',observed,event_version+1) then raise exception 'fresh adverse evidence rejected';end if;
 if not exists(select 1 from public.spry_clients where id=wid and service_tier='suspended') then raise exception 'fresh adverse evidence failed to suspend';end if;
 if exists(select 1 from public.spry_orders where id=oid and payment_event_version<>payment_reconciled_version) then raise exception 'reconciled event remained dirty';end if;
 select observed_at into observed from public.spry_financial_observations where order_id=oid;
 if public.spry_defer_payment_reconciliation(oid,observed,event_version) then raise exception 'stale retry accepted';end if;
 if not public.spry_defer_payment_reconciliation(oid,observed,event_version+1) then raise exception 'retry not scheduled';end if;
 if not exists(select 1 from public.spry_orders where id=oid and payment_reconciliation_failures=1 and payment_reconciliation_retry_at>clock_timestamp()) then raise exception 'retry backoff missing';end if;
 if not public.spry_observe_payment_versioned(oid,'pi_'||replace(oid::text,'-',''),150000,0,0,'open',observed,event_version+1) then raise exception 'manual retry rejected';end if;
 if exists(select 1 from public.spry_orders where id=oid and (payment_reconciliation_failures<>0 or payment_reconciliation_retry_at is not null)) then raise exception 'successful retry did not clear backoff';end if;


 if not exists(select 1 from public.spry_operation_audit where target=c::text) then raise exception 'audit missing';end if;
end $$;
rollback;
