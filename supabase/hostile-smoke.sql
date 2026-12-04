-- Rollback-only regression. No external providers or permanent records.
begin;
do $$ declare c uuid; e uuid:=gen_random_uuid(); em text:=gen_random_uuid()::text||'@example.invalid'; used bigint; begin
 -- Reserve a small additional allowance relative to existing spend, without deleting records.
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 if used>999999000 then raise exception 'budget smoke requires headroom';end if;
 update public.spry_ai_budget set daily_microusd=used+1000,model='synthetic-test-model',input_microusd_per_token=1,output_microusd_per_token=2 where id;
 if not public.spry_reserve_ai('synthetic-test-model',100,100) then raise exception 'valid reservation rejected';end if;
 if public.spry_reserve_ai('synthetic-test-model',900,100) then raise exception 'budget overrun';end if;
 if public.spry_reserve_ai('wrong-model',1,1) then raise exception 'model mismatch';end if;
 if public.spry_reserve_ai('synthetic-test-model',-1,1) then raise exception 'invalid token count accepted';end if;
 c:=public.spry_capture(e,em,'Synthetic hardening fixture','','profile','{"marketing":true}'::jsonb);
 if c is distinct from public.spry_capture(e,em,'Synthetic hardening fixture','','profile','{}'::jsonb) then raise exception 'idempotence';end if;
 begin perform public.spry_capture(e,em,'Synthetic hardening fixture','','inquiry','{}'::jsonb);raise exception using errcode='Z0001',message='cross-kind replay accepted';exception when sqlstate 'P0001' then null;end;
 if not public.spry_marketing_optin(c,gen_random_uuid()::text) then raise exception 'confirmation intent missing';end if;
 if not (public.spry_operational_metrics() ? 'ai_reserved_microusd_24h') then raise exception 'metrics missing';end if;
end $$;
set local role authenticated;
do $$ begin
 begin perform 1 from public.spry_ai_budget;raise exception 'browser reads budget';exception when insufficient_privilege then null;end;
 begin perform public.spry_reserve_ai('synthetic-test-model',1,1);raise exception 'browser reserves AI';exception when insufficient_privilege then null;end;
 begin perform 1 from public.spry_confirmation_jobs;raise exception 'browser reads confirmation jobs';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
