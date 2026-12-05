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
 select o.id,o.kind,o.amount from public.spry_orders o
 where o.status='paid' and o.paid_at>=now()-interval '30 days'
 and exists(select 1 from tagged t where t.contact_id=o.contact_id and t.created_at<=o.created_at)
 )
 select jsonb_build_object('window_days',30,
 'captures',coalesce((select jsonb_agg(to_jsonb(x)) from
 (select offer,count(*) as captures,count(distinct contact_id) as contacts from tagged group by offer) x),'[]'::jsonb),
 'associated_paid_orders',coalesce((select jsonb_agg(to_jsonb(x)) from
 (select kind,count(*) as orders,sum(amount) as gross_cents from linked group by kind) x),'[]'::jsonb));
$$;
revoke all on function public.spry_concierge_summary() from public,anon,authenticated;
grant execute on function public.spry_concierge_summary() to service_role;
commit;
