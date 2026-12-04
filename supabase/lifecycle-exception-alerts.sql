begin;
-- One alert per service job, at most ten new alerts per UTC day.
create function public.spry_enqueue_lifecycle_alerts() returns integer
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
 select 'service-delivery:'||j.id::text,'service_delivery_exception',j.id
 from public.spry_lifecycle_delivery_receipts j join public.spry_campaign_templates t on t.kind=j.kind
 where j.needs_review and not t.marketing
 and not exists(select 1 from public.spry_wl_notifications q where q.event_key='service-delivery:'||j.id::text)
 order by j.updated_at,j.id limit remaining
 on conflict(event_key) do nothing;
 get diagnostics n=row_count; return n;
end $$;
revoke all on function public.spry_enqueue_lifecycle_alerts() from public,anon,authenticated;
grant execute on function public.spry_enqueue_lifecycle_alerts() to service_role;
create or replace function public.spry_claim_assessment_notice() returns setof public.spry_wl_notifications
 language plpgsql security invoker set search_path='' as $$begin
 update public.spry_wl_notifications set state='failed' where category in ('assessment_exception','service_delivery_exception') and state='running' and next_at<=now() and attempts>=5;
 if not exists(select 1 from public.spry_wl_notify_settings where id and enabled and cardinality(recipients)>0) then return;end if;
 return query update public.spry_wl_notifications n set state='running',attempts=n.attempts+1,lease=gen_random_uuid(),next_at=now()+interval '10 minutes' where n.id=(select q.id from public.spry_wl_notifications q where q.category in ('assessment_exception','service_delivery_exception') and q.state in ('queued','running') and q.next_at<=now() and q.attempts<5 order by q.created_at for update skip locked limit 1) returning n.*;
end $$;
commit;
