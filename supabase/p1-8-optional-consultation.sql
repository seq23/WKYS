-- Apply after P1.8 with lifecycle scheduler paused and drained. Do not alter signed agreements.
begin;
update public.spry_campaign_templates set enabled=false where kind='consultation';
update public.spry_campaign_templates set body='Your reviewed SPRY AI Blueprint is available in your private portal. Sign in to access your personalized self-service implementation roadmap.' where kind='blueprint_ready';
update public.spry_lifecycle_jobs set state='skipped',updated_at=now() where kind='consultation' and state='queued' and attempts=0;
create or replace function public.spry_optional_consultation_version() returns integer language sql immutable set search_path='' as $$ select 1 $$;
revoke all on function public.spry_optional_consultation_version() from public,anon,authenticated;
grant execute on function public.spry_optional_consultation_version() to service_role;
commit;
