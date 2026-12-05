begin;
-- Preserve the historical migration. Expand opt-in to explicit inquiry consent.
create or replace function public.spry_marketing_optin(p_contact uuid,p_hash text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(73945101);
 if not exists(select 1 from public.spry_contact_events where contact_id=p_contact and kind in ('profile','inquiry') and payload->>'marketing'='true') then return false; end if;
 if exists(select 1 from public.spry_marketing_preferences where contact_id=p_contact) then return false; end if;
 if (select count(*) from public.spry_marketing_preferences where created_at>now()-interval '1 day')>=50 then return false; end if;
 insert into public.spry_marketing_preferences(contact_id,consent_at,confirmation_hash) values(p_contact,now(),p_hash) on conflict do nothing;
 return found;
end $$;
revoke all on function public.spry_marketing_optin(uuid,text) from public,anon,authenticated;
grant execute on function public.spry_marketing_optin(uuid,text) to service_role;
-- Aggregate observed captures, not website visitors or causal attribution.
create or replace function public.spry_growth_summary() returns jsonb language sql security invoker set search_path='' as $$
 select jsonb_build_object('window_days',30,'tools',coalesce((select jsonb_agg(to_jsonb(t)) from (select payload->'diagnostic'->>'tool' as tool,count(*) as submissions,count(distinct contact_id) as contacts from public.spry_contact_events where created_at>=now()-interval '30 days' and payload->'diagnostic'->>'tool' is not null group by 1 order by 1) t),'[]'::jsonb),'sources',coalesce((select jsonb_agg(to_jsonb(t)) from (select coalesce(payload->'attribution'->>'utm_source','unattributed') as source,count(distinct contact_id) as contacts from public.spry_contact_events where created_at>=now()-interval '30 days' group by 1 order by 2 desc limit 50) t),'[]'::jsonb),'paid_orders',coalesce((select jsonb_agg(to_jsonb(t)) from (select kind,count(*) as orders,sum(amount) as gross_cents from public.spry_orders where status='paid' group by kind) t),'[]'::jsonb));
$$;
revoke all on function public.spry_growth_summary() from public,anon,authenticated;
grant execute on function public.spry_growth_summary() to service_role;
commit;
