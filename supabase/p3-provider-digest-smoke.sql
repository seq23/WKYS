begin;
do $$
declare d date:=(now() at time zone 'UTC')::date; e jsonb:='{"payouts":{"state":"disabled"},"refunds":{"state":"disabled"}}';
begin
 if has_function_privilege('anon','public.spry_p3_save_provider_digest(date,jsonb)','EXECUTE') or has_function_privilege('authenticated','public.spry_p3_save_provider_digest(date,jsonb)','EXECUTE') then raise exception 'provider digest authorization';end if;
 if public.spry_p3_save_provider_digest(d-1,e) or public.spry_p3_save_provider_digest(d,'{}') then raise exception 'invalid evidence accepted';end if;
 update public.spry_automation_settings set paused=true where id;
 if public.spry_p3_save_provider_digest(d,e) then raise exception 'pause ignored';end if;
 if not exists(select 1 from public.spry_p3_daily_digest where day=d) then
 update public.spry_automation_settings set paused=false where id;
 if not public.spry_p3_save_provider_digest(d,e) or public.spry_p3_save_provider_digest(d,e) then raise exception 'daily idempotency';end if;
 if not exists(select 1 from public.spry_p3_daily_digest where day=d and metrics->'provider_evidence'=e) then raise exception 'missing evidence';end if;
 end if;
end $$;
rollback;
