begin;
create or replace function public.spry_concierge_summary() returns jsonb
language sql security invoker set search_path='' as $$
 with tagged as (
 select contact_id,created_at,payload->'attribution'->>'utm_campaign' as offer
 from public.spry_contact_events
 where payload->'attribution'->>'utm_source'='spry_alex'
 and payload->'attribution'->>'utm_medium'='ai_concierge'
 and payload->'attribution'->>'utm_campaign' in ('blueprint','transformation')
 and created_at>=now()-interval '30 days'
 ), linked as (
 select o.id,o.kind,o.amount,t.offer from public.spry_orders o
 join lateral (select e.payload->'attribution'->>'utm_campaign' as offer,e.payload->'attribution'->>'utm_source' as source,e.payload->'attribution'->>'utm_medium' as medium from public.spry_contact_events e where e.contact_id=o.contact_id and e.created_at<=o.created_at and e.created_at>=o.created_at-interval '30 days' and e.payload ? 'attribution' order by e.created_at desc,e.id desc limit 1) t on true
 where o.status='paid' and o.paid_at>=now()-interval '30 days'
 and t.source='spry_alex' and t.medium='ai_concierge'
 and ((o.kind='assessment' and t.offer='blueprint') or (o.kind='implementation' and t.offer='transformation'))
 )
 select jsonb_build_object('window_days',30,'method','last observed tagged capture before order, matching offer; not causal',
 'captures',coalesce((select jsonb_agg(to_jsonb(x)) from
 (select offer,count(*) as captures,count(distinct contact_id) as contacts from tagged group by offer) x),'[]'::jsonb),
 'associated_paid_orders',coalesce((select jsonb_agg(to_jsonb(x)) from
 (select kind,count(*) as orders,sum(amount) as gross_cents from linked group by kind) x),'[]'::jsonb));
$$;
revoke all on function public.spry_concierge_summary() from public,anon,authenticated;
grant execute on function public.spry_concierge_summary() to service_role;
commit;

-- Applied after concierge-attribution.sql; versioned readback marker.
create or replace function public.spry_concierge_attribution_version() returns integer language sql immutable set search_path='' as $$select 2$$;
revoke all on function public.spry_concierge_attribution_version() from public,anon,authenticated;
grant execute on function public.spry_concierge_attribution_version() to service_role;
