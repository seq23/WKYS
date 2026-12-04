-- Fifth additive migration. Do not change already-applied migrations.
begin;
-- Reserve against an operator-approved daily conservative dollar ceiling before provider calls.
-- Units are millionths of a USD. Reservations are never refunded on ambiguous failures.
create table public.spry_ai_budget (
 id boolean primary key default true check(id), daily_microusd bigint not null default 0 check(daily_microusd between 0 and 1000000000),
 model text not null default 'gpt-4.1-mini', input_microusd_per_token bigint not null default 0 check(input_microusd_per_token between 0 and 1000000),
 output_microusd_per_token bigint not null default 0 check(output_microusd_per_token between 0 and 1000000));
insert into public.spry_ai_budget default values;
create table public.spry_ai_reservations(id uuid primary key default gen_random_uuid(),model text not null, reserved_microusd bigint not null check(reserved_microusd>0), created_at timestamptz not null default now());
create index spry_ai_reservations_created on public.spry_ai_reservations(created_at);
create function public.spry_reserve_ai(p_model text,p_input bigint,p_output bigint) returns boolean language plpgsql security invoker set search_path='' as $$
declare cfg public.spry_ai_budget%rowtype; cost bigint; used bigint; begin
 if p_input not between 1 and 1000000 or p_output not between 1 and 6000 then return false; end if;
 select * into cfg from public.spry_ai_budget where id for update;
 if not found or cfg.model<>p_model or cfg.input_microusd_per_token<=0 or cfg.output_microusd_per_token<=0 then return false; end if;
 cost:=p_input*cfg.input_microusd_per_token+p_output*cfg.output_microusd_per_token;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 if cost>cfg.daily_microusd-used then return false;end if;
 insert into public.spry_ai_reservations(model,reserved_microusd) values(p_model,cost);return true;
end $$;
-- Serialize duplicate event IDs; never report success for a concurrent conflicting replay.
create or replace function public.spry_capture(p_id uuid,p_email text,p_name text,p_company text,p_kind text,p_payload jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare cid uuid; existing uuid; prior_kind text; begin
 if p_kind not in ('inquiry','profile') or p_id is null or p_email is null or length(p_email)>254 or length(p_name) not between 1 and 120 or length(p_company)>160 or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>16000 then raise exception 'invalid source';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,73945103));
 select contact_id,kind into existing,prior_kind from public.spry_contact_events where id=p_id;
 if existing is not null then
  if prior_kind<>p_kind or not exists(select 1 from public.spry_contacts where id=existing and email=lower(btrim(p_email))) then raise exception 'reference mismatch';end if;
  return existing;
 end if;
 -- Bound repeated unsolicited capture for an email; retries above remain idempotent.
 perform pg_advisory_xact_lock(hashtextextended(lower(btrim(p_email)),73945104));
 if (select count(*) from public.spry_contact_events e join public.spry_contacts c on c.id=e.contact_id where c.email=lower(btrim(p_email)) and e.created_at>now()-interval '1 hour')>=10 then raise exception 'capture rate exceeded';end if;
 insert into public.spry_contacts(email,name,company,source,stage) values(lower(btrim(p_email)),p_name,p_company,p_kind,case when p_kind='profile' then 'profile_completed' else 'new_inquiry' end) on conflict(email) do update set updated_at=now() returning id into cid;
 insert into public.spry_contact_events(id,contact_id,kind,payload) values(p_id,cid,p_kind,p_payload);
 update public.spry_contacts set stage='profile_completed' where id=cid and p_kind='profile' and stage='new_inquiry';return cid;
end $$;
create index if not exists spry_contact_events_contact_created on public.spry_contact_events(contact_id,created_at);
-- Durable opt-in confirmation delivery, with the token derived from an existing server-only secret.
-- Existing pending requests can be recovered without storing a raw token in the database.
create table public.spry_confirmation_jobs(contact_id uuid primary key references public.spry_contacts(id), state text not null default 'queued' check(state in ('queued','running','done','failed','skipped')), attempts integer not null default 0, first_attempt_at timestamptz, lease_id uuid, lease_until timestamptz, next_at timestamptz not null default now(),provider_id text, updated_at timestamptz not null default now());
create function public.spry_confirmation_claim() returns setof public.spry_confirmation_jobs language plpgsql security invoker set search_path='' as $$ begin
 perform pg_advisory_xact_lock(73945105);
 if not exists(select 1 from public.spry_commercial_settings where id and marketing_enabled) or not exists(select 1 from public.spry_automation_settings where id and not paused and email_enabled) then return;end if;
 insert into public.spry_confirmation_jobs(contact_id) select contact_id from public.spry_marketing_preferences where confirmed_at is null and unsubscribed_at is null and suppressed_at is null and consent_at>now()-interval '7 days' on conflict do nothing;
 update public.spry_confirmation_jobs set state='failed',lease_id=null,lease_until=null,updated_at=now() where state='running' and lease_until<now();
 update public.spry_confirmation_jobs set state='failed',updated_at=now() where state='queued' and first_attempt_at<now()-interval '20 hours';
 if (select count(*) from public.spry_confirmation_jobs where state in ('running','done','failed') and updated_at>now()-interval '24 hours')>=50 then return;end if;
 return query with candidate as(select j.contact_id from public.spry_confirmation_jobs j join public.spry_marketing_preferences p on p.contact_id=j.contact_id join public.spry_contacts c on c.id=j.contact_id where j.state='queued' and j.next_at<=now() and j.attempts<3 and (j.first_attempt_at is null or j.first_attempt_at>now()-interval '20 hours') and p.confirmed_at is null and p.unsubscribed_at is null and p.suppressed_at is null and p.consent_at>now()-interval '7 days' and not c.service_email_opt_out order by j.next_at,j.contact_id for update of j skip locked limit 1) update public.spry_confirmation_jobs j set state='running',attempts=j.attempts+1,first_attempt_at=coalesce(j.first_attempt_at,now()),lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=now() from candidate where j.contact_id=candidate.contact_id returning j.*;
end $$;
-- Enforce private access and protect budget and operational configuration from browser clients.
do $$ declare t text; begin foreach t in array array['spry_ai_budget','spry_ai_reservations','spry_confirmation_jobs'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select,insert,update on public.%I to service_role',t);
 end loop;end $$;
revoke all on function public.spry_reserve_ai(text,bigint,bigint),public.spry_confirmation_claim() from public,anon,authenticated;
grant execute on function public.spry_reserve_ai(text,bigint,bigint),public.spry_confirmation_claim() to service_role;
create function public.spry_operational_metrics() returns jsonb language sql security invoker set search_path='' as $$
 select jsonb_build_object('period_days',7,'new_contacts',(select count(*) from public.spry_contacts where created_at>now()-interval '7 days'), 'inquiries',(select count(*) from public.spry_contact_events where kind='inquiry' and created_at>now()-interval '7 days'),'profiles',(select count(*) from public.spry_contact_events where kind='profile' and created_at>now()-interval '7 days'),'assessment_payments',(select count(*) from public.spry_orders where kind='assessment' and paid_at>now()-interval '7 days'),'implementation_payments',(select count(*) from public.spry_orders where kind='implementation' and paid_at>now()-interval '7 days'),'recorded_gross_cents',(select coalesce(sum(amount),0) from public.spry_orders where paid_at>now()-interval '7 days'),'failed_automation',(select count(*) from public.spry_automation_jobs where state='failed'),'failed_confirmation',(select count(*) from public.spry_confirmation_jobs where state='failed'),'failed_backup',(select count(*) from public.spry_sheet_backup where state='failed'),'unresolved_payments',(select count(*) from public.spry_payment_exceptions where state='open'),'ai_reserved_microusd_24h',(select coalesce(sum(reserved_microusd),0) from public.spry_ai_reservations where created_at>now()-interval '24 hours'));
$$;
revoke all on function public.spry_operational_metrics() from public,anon,authenticated;
grant execute on function public.spry_operational_metrics() to service_role;
create or replace function public.spry_marketing_claim() returns setof public.spry_marketing_jobs language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(73945102);
 update public.spry_marketing_jobs set state='failed',error_code='LEASE_EXPIRED_REVIEW',lease_id=null,lease_until=null,updated_at=now() where state='running' and lease_until<now();
 if not exists(select 1 from public.spry_commercial_settings where id and marketing_enabled and length(btrim(mailing_address))>=10) or not exists(select 1 from public.spry_automation_settings where id and not paused and email_enabled) then return; end if;
 update public.spry_marketing_jobs j set state='skipped',updated_at=now() where j.state='queued' and (exists(select 1 from public.spry_orders o where o.contact_id=j.contact_id and o.status='paid') or exists(select 1 from public.spry_contacts c where c.id=j.contact_id and (c.stage in ('closed','graduated','implementation') or c.service_email_opt_out)) or exists(select 1 from public.spry_marketing_preferences p where p.contact_id=j.contact_id and (p.unsubscribed_at is not null or p.suppressed_at is not null)));
 update public.spry_marketing_jobs j set state='skipped',updated_at=now() where j.state='queued' and exists(select 1 from public.spry_campaign_templates t where t.kind='education_'||j.step::text and not t.enabled);
 if (select count(*) from public.spry_marketing_jobs where state in ('done','running') and updated_at>now()-interval '1 day')+(select count(*) from public.spry_lifecycle_jobs where state in ('done','running') and updated_at>now()-interval '1 day')>=50 then return; end if;
 return query with candidate as (select j.id from public.spry_marketing_jobs j join public.spry_marketing_preferences p on p.contact_id=j.contact_id where j.state='queued' and j.due_at<=now() and p.confirmed_at is not null and p.unsubscribed_at is null and p.suppressed_at is null and exists(select 1 from public.spry_campaign_templates t where t.kind='education_'||j.step::text and t.enabled) and not exists(select 1 from public.spry_lifecycle_jobs l where l.contact_id=j.contact_id and l.state in ('done','running') and l.updated_at>now()-interval '1 day') and not exists(select 1 from public.spry_marketing_jobs earlier where earlier.contact_id=j.contact_id and earlier.step<j.step and (earlier.state not in ('done','skipped') or (earlier.state='done' and earlier.updated_at>now()-interval '1 day'))) order by j.due_at,j.id for update of j skip locked limit 1)
 update public.spry_marketing_jobs j set state='running',lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=now() from candidate where j.id=candidate.id returning j.*;
end $$;
drop policy funnel_active_requests on public.spry_portal_requests;
create policy funnel_active_requests on public.spry_portal_requests as restrictive for all to authenticated using(exists(select 1 from public.spry_founders where user_id=(select auth.uid())) or exists(select 1 from public.spry_clients c where c.id=spry_portal_requests.client_id and c.service_tier<>'suspended')) with check(exists(select 1 from public.spry_founders where user_id=(select auth.uid())) or exists(select 1 from public.spry_clients c where c.id=spry_portal_requests.client_id and c.service_tier<>'suspended'));
-- Service-role-only rate counters; one-hour buckets and automatic cleanup. No raw IP stored.
create table public.spry_public_rate_counters(scope text not null, key_hash text not null, bucket timestamptz not null, hits integer not null default 0,primary key(scope,key_hash,bucket));
alter table public.spry_public_rate_counters enable row level security;
revoke all on public.spry_public_rate_counters from public,anon,authenticated;grant select,insert,update,delete on public.spry_public_rate_counters to service_role;
create function public.spry_public_rate(p_scope text,p_key text) returns boolean language plpgsql security invoker set search_path='' as $$ declare b timestamptz:=date_trunc('hour',now()); a integer; total integer; max_local integer; max_global integer; begin
 if p_scope not in ('capture','checkout','email_login') or p_key !~ '^[0-9a-f]{64}$' then return false;end if;
 max_local:=case p_scope when 'capture' then 20 when 'checkout' then 10 else 8 end;max_global:=case p_scope when 'capture' then 300 when 'checkout' then 100 else 100 end;
 perform pg_advisory_xact_lock(hashtextextended(p_scope,73945106));
 delete from public.spry_public_rate_counters where scope=p_scope and bucket<now()-interval '2 days';
 select hits into a from public.spry_public_rate_counters where scope=p_scope and key_hash=p_key and bucket=b;
 select hits into total from public.spry_public_rate_counters where scope=p_scope and key_hash='global' and bucket=b;
 if coalesce(a,0)>=max_local or coalesce(total,0)>=max_global then return false;end if;
 insert into public.spry_public_rate_counters(scope,key_hash,bucket,hits) values(p_scope,p_key,b,1),(p_scope,'global',b,1) on conflict(scope,key_hash,bucket) do update set hits=spry_public_rate_counters.hits+1;return true;
end $$;
revoke all on function public.spry_public_rate(text,text) from public,anon,authenticated;grant execute on function public.spry_public_rate(text,text) to service_role;
insert into public.spry_campaign_templates(kind,marketing,subject,body,enabled) values('intake_reminder',false,'Continue your SPRY assessment','Your private assessment is waiting for you. Continue when convenient.',true),('report_ready',false,'Your SPRY blueprint is ready','Your reviewed blueprint is available in your private client portal.',true) on conflict(kind) do nothing;
-- Acquisition attribution is explicitly observed first/last event, not a causal marketing claim.
create function public.spry_source_metrics() returns jsonb language sql security invoker set search_path='' as $$
 with e as (select c.id,c.source,coalesce((select nullif(x.payload->'attribution'->>'utm_source','') from public.spry_contact_events x where x.contact_id=c.id order by x.created_at,x.id limit 1),c.source,'unknown') as first_source,coalesce((select nullif(x.payload->'attribution'->>'utm_source','') from public.spry_contact_events x where x.contact_id=c.id order by x.created_at desc,x.id desc limit 1),c.source,'unknown') as last_source from public.spry_contacts c where c.created_at>now()-interval '7 days'), grouped as(select first_source,last_source,count(*) contacts,count(*) filter(where exists(select 1 from public.spry_orders o where o.contact_id=e.id and o.kind='assessment' and o.status='paid')) assessment_customers from e group by first_source,last_source) select coalesce(jsonb_agg(to_jsonb(grouped) order by contacts desc,first_source,last_source),'[]'::jsonb) from grouped;
$$;
revoke all on function public.spry_source_metrics() from public,anon,authenticated;grant execute on function public.spry_source_metrics() to service_role;
create table public.spry_weekly_metrics(week_start date primary key,metrics jsonb not null,recorded_at timestamptz not null default now());
alter table public.spry_weekly_metrics enable row level security;revoke all on public.spry_weekly_metrics from public,anon,authenticated;grant select,insert on public.spry_weekly_metrics to service_role;
create function public.spry_weekly_snapshot() returns boolean language plpgsql security invoker set search_path='' as $$ begin
 if exists(select 1 from public.spry_weekly_metrics where week_start=date_trunc('week',now() at time zone 'UTC')::date) then return false;end if;
 insert into public.spry_weekly_metrics(week_start,metrics) values(date_trunc('week',now() at time zone 'UTC')::date,public.spry_operational_metrics()||jsonb_build_object('source_attribution',public.spry_source_metrics())) on conflict do nothing;return found;
end $$;
revoke all on function public.spry_weekly_snapshot() from public,anon,authenticated;grant execute on function public.spry_weekly_snapshot() to service_role;
commit;
