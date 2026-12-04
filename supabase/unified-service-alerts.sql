begin;
create or replace function public.spry_enqueue_lifecycle_alerts() returns integer
language plpgsql security invoker set search_path='' as $$
declare n integer; remaining integer;
begin
 perform pg_advisory_xact_lock(81219011);
 if not exists(select 1 from public.spry_wl_notify_settings where id and enabled
   and cardinality(recipients)>0 and (categories @> array['*']::text[] or categories @> array['service_delivery_exception']::text[])) then return 0; end if;
 select greatest(0,10-count(*))::integer into remaining from public.spry_wl_notifications
 where category='service_delivery_exception' and created_at >= date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
 if remaining=0 then return 0; end if;
 insert into public.spry_wl_notifications(event_key,category,target)
 select case when j.source='invitation' then 'service-invitation:' else 'service-delivery:' end||j.record_id,
 'service_delivery_exception',j.record_id::uuid
 from public.spry_service_delivery_overview j
 where j.needs_review and j.source in ('lifecycle','invitation')
 and not exists(select 1 from public.spry_wl_notifications q where q.event_key=
 (case when j.source='invitation' then 'service-invitation:' else 'service-delivery:' end||j.record_id))
 order by j.updated_at nulls first,j.source,j.record_id limit remaining
 on conflict(event_key) do nothing;
 get diagnostics n=row_count; return n;
end $$;
revoke all on function public.spry_enqueue_lifecycle_alerts() from public,anon,authenticated;
grant execute on function public.spry_enqueue_lifecycle_alerts() to service_role;
create function public.spry_unified_service_alerts_version() returns integer language sql immutable security invoker set search_path='' as $$select 1$$;
revoke all on function public.spry_unified_service_alerts_version() from public,anon,authenticated;
grant execute on function public.spry_unified_service_alerts_version() to service_role;
commit;
