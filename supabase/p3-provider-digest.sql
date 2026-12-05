-- Extend existing daily snapshot and worklist, no new tables or privileges.
begin;
create function public.spry_p3_save_provider_digest(p_day date,p_evidence jsonb) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if p_day is distinct from (now() at time zone 'UTC')::date or p_evidence is null or jsonb_typeof(p_evidence)<>'object' or octet_length(p_evidence::text)>8000 or not (p_evidence ? 'payouts' and p_evidence ? 'refunds') then return false;end if;
 if not exists(select 1 from public.spry_automation_settings where id and not paused) then return false;end if;
 perform pg_advisory_xact_lock(73945193);
 if not exists(select 1 from public.spry_automation_settings where id and not paused) then return false;end if;
 insert into public.spry_p3_daily_digest(day,metrics) values(p_day,public.spry_p3_conversion_summary()||jsonb_build_object('measurement',public.spry_p3_measurement_summary(),'provider_evidence',p_evidence)) on conflict do nothing;return found;
end $$;
revoke all on function public.spry_p3_save_provider_digest(date,jsonb) from public,anon,authenticated;
grant execute on function public.spry_p3_save_provider_digest(date,jsonb) to service_role;
alter table public.spry_p3_assignments drop constraint spry_p3_assignments_kind_check;
alter table public.spry_p3_assignments add constraint spry_p3_assignments_kind_check check(kind in ('assessment_exception','strategy_consultation','payment_exception','payment_hold','automation_failure','confirmation_failure','backup_failure','service_delivery_failure','marketing_delivery_failure','editorial_hold'));
create or replace view public.spry_p3_routable with (security_invoker=true) as
 select 'assessment_exception'::text as kind,id::text as target,code as label,created_at as due_at from public.spry_assessment_exceptions where state in ('open','reviewed')
 union all select 'strategy_consultation',uid,'Customer-requested strategy consultation',starts_at from public.spry_cal_bookings where kind='strategy' and state='confirmed' and starts_at>=now()
 union all select 'payment_exception',event_id,'Payment exception: verify provider evidence',created_at from public.spry_payment_exceptions where state='open'
 union all select 'payment_hold',client_id::text,'Payment hold: no automatic release',updated_at from public.spry_payment_holds where state in ('active','manual')
 union all select 'automation_failure',id::text,'Automation job requires recovery review',updated_at from public.spry_automation_jobs where state='failed' or (state='running' and lease_until<now())
 union all select 'confirmation_failure',contact_id::text,'Consent confirmation requires review',updated_at from public.spry_confirmation_jobs where state='failed'
 union all select 'backup_failure',event_id::text,'CRM backup requires review',updated_at from public.spry_sheet_backup where state='failed'
 union all select 'service_delivery_failure',source||'_'||record_id,'Service delivery evidence requires review',updated_at from public.spry_service_delivery_overview where needs_review
 union all select 'marketing_delivery_failure',d.id::text,'Marketing delivery evidence requires review',d.updated_at from public.spry_lifecycle_delivery_receipts d join public.spry_campaign_templates t on t.kind=d.kind where t.marketing and d.needs_review
 union all select 'editorial_hold',client_id::text,'Editorial hold: resolve in existing Blueprint review',updated_at from public.spry_blueprint_holds;
revoke all on public.spry_p3_routable from public,anon,authenticated;
grant select on public.spry_p3_routable to service_role;
alter table public.spry_concierge_workload drop constraint spry_concierge_workload_category_check;
alter table public.spry_concierge_workload add constraint spry_concierge_workload_category_check check(category in ('presales_call','presales_followup','strategy_consultation','exception','blueprint_review_observed','exception_routing_observed'));
commit;
