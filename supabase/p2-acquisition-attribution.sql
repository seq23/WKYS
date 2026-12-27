-- Apply in the existing migration sequence, with workers paused and drained.
-- No historical guess/backfill; the event belongs to the exact new checkout contact.
begin;
alter table public.spry_orders add column if not exists acquisition_event_id uuid references public.spry_contact_events(id);
create or replace function public.spry_guard_acquisition_event() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and new.acquisition_event_id is distinct from old.acquisition_event_id then raise exception 'order acquisition event is immutable';end if;
 if new.acquisition_event_id is not null and not exists(select 1 from public.spry_contact_events e where e.id=new.acquisition_event_id and e.contact_id=new.contact_id and e.kind='profile') then raise exception 'order acquisition event contact mismatch';end if;
 return new;
end $$;
create trigger spry_guard_acquisition_event before insert or update of acquisition_event_id,contact_id on public.spry_orders for each row execute function public.spry_guard_acquisition_event();
create or replace function public.spry_acquisition_summary() returns jsonb language sql security invoker set search_path='' as $$
 with observed as (
 select o.id,o.status,o.kind,o.amount,o.paid_at,o.stripe_session,coalesce(e.payload->'attribution'->>'landing','unattributed') landing,coalesce(e.payload->'attribution'->>'utm_source','unattributed') source
 from public.spry_orders o left join public.spry_contact_events e on e.id=o.acquisition_event_id and e.contact_id=o.contact_id where o.kind='assessment' and o.created_at>=now()-interval '30 days'
 ), rows as (
 select landing,source,count(*) filter(where stripe_session is not null) checkout_orders,
 count(*) filter(where status='paid' and paid_at is not null and left(stripe_session,8)='cs_live_') paid_live_orders,
 coalesce(sum(amount) filter(where status='paid' and paid_at is not null and left(stripe_session,8)='cs_live_'),0) gross_live_paid_cents,
 count(*) filter(where status='comped') complimentary_orders,
 count(*) filter(where left(stripe_session,8)='cs_test_' and status<>'comped') sandbox_orders,
 count(*) filter(where status='refunded') refunded_orders
 from observed group by landing,source order by paid_live_orders desc,checkout_orders desc,landing,source limit 100
 ) select jsonb_build_object('window_days',30,'basis','order_created_at; navigation hints, not causal attribution; live paid gross excludes refunds and comped; no visitor denominator','rows',coalesce((select jsonb_agg(to_jsonb(rows)) from rows),'[]'::jsonb),'visits',null,'indexed_urls',null,'verified_citations',null);
$$;
revoke all on function public.spry_guard_acquisition_event(),public.spry_acquisition_summary() from public,anon,authenticated;
grant execute on function public.spry_guard_acquisition_event(),public.spry_acquisition_summary() to service_role;
commit;
