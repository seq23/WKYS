-- Apply after funnel.sql. No existing customer data is deleted.
begin;
alter table public.spry_contacts add column service_email_opt_out boolean not null default false;
create table public.spry_automation_jobs (
 id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('assessment_draft','intake_reminder','report_ready')),
 dedupe_key text not null unique, contact_id uuid not null references public.spry_contacts(id),
 state text not null default 'queued' check(state in ('queued','running','done','failed','skipped')),
 attempts integer not null default 0, available_at timestamptz not null default now(), lease_id uuid, lease_until timestamptz,
 error_code text not null default '', receipt text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index spry_jobs_due on public.spry_automation_jobs(state,available_at);
alter table public.spry_automation_jobs enable row level security;
revoke all on public.spry_automation_jobs from public,anon,authenticated;
grant all on public.spry_automation_jobs to service_role;
create table public.spry_automation_settings (id boolean primary key default true check(id), paused boolean not null default true, email_enabled boolean not null default false);
insert into public.spry_automation_settings default values;
alter table public.spry_automation_settings enable row level security;
revoke all on public.spry_automation_settings from public,anon,authenticated;
grant all on public.spry_automation_settings to service_role;
-- Durable reconciliation scanner: eligible records are discovered even if a prior request crashed.
create function public.spry_scan_jobs() returns void language sql security invoker set search_path='' as $$
 insert into public.spry_automation_jobs(kind,dedupe_key,contact_id)
 select 'assessment_draft','draft:'||a.client_id||':'||a.revision,c.id from public.spry_assessments a join public.spry_contacts c on c.client_id=a.client_id join public.spry_clients w on w.id=a.client_id
 where a.status='submitted' and a.ai_consent_at is not null and a.draft_status='idle' and w.service_tier<>'suspended' and c.stage<>'closed'
 on conflict(dedupe_key) do nothing;
 insert into public.spry_automation_jobs(kind,dedupe_key,contact_id)
 select 'intake_reminder','intake:'||a.client_id||':'||n,c.id from public.spry_assessments a join public.spry_contacts c on c.client_id=a.client_id join public.spry_clients w on w.id=a.client_id cross join (values(2),(5)) t(n)
 where a.status='intake' and a.updated_at<now()-make_interval(days=>n) and w.service_tier='assessment' and c.stage<>'closed' and not c.service_email_opt_out and c.invite_status='sent' and (select email_enabled from public.spry_automation_settings where id)
 and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid')
 and (n=2 or exists(select 1 from public.spry_automation_jobs j where j.dedupe_key='intake:'||a.client_id||':2' and j.state='done' and j.updated_at<now()-interval '2 days'))
 on conflict(dedupe_key) do nothing;
 insert into public.spry_automation_jobs(kind,dedupe_key,contact_id)
 select 'report_ready','report:'||a.client_id,c.id from public.spry_assessments a join public.spry_contacts c on c.client_id=a.client_id join public.spry_clients w on w.id=a.client_id
 where a.status='published' and w.service_tier<>'suspended' and c.stage<>'closed' and not c.service_email_opt_out and c.invite_status='sent' and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid') and (select email_enabled from public.spry_automation_settings where id)
 on conflict(dedupe_key) do nothing;
$$;
-- Atomic single claim; expired running jobs require human review instead of unsafe provider replay.
create function public.spry_claim_job() returns setof public.spry_automation_jobs language plpgsql security invoker set search_path='' as $$
begin
 update public.spry_automation_jobs set state='failed',error_code='LEASE_EXPIRED_REVIEW',updated_at=now(),lease_id=null,lease_until=null where state='running' and lease_until<now();
 if (select paused from public.spry_automation_settings where id) then return; end if;
 return query with candidate as (select id from public.spry_automation_jobs where state='queued' and available_at<=now() and (kind='assessment_draft' or (select email_enabled from public.spry_automation_settings where id)) order by available_at,id for update skip locked limit 1)
 update public.spry_automation_jobs j set state='running',attempts=j.attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=now() from candidate where j.id=candidate.id returning j.*;
end $$;
revoke all on function public.spry_scan_jobs(),public.spry_claim_job() from public,anon,authenticated;
grant execute on function public.spry_scan_jobs(),public.spry_claim_job() to service_role;
alter table public.spry_assessments add column ai_review text not null default '';
-- Explicitly qualify outer table references; preserve original policy semantics.
do $$ declare t text; begin foreach t in array array['spry_systems','spry_guides','spry_portal_milestones'] loop
 execute format('drop policy funnel_tier_read on public.%I',t);
 execute format('create policy funnel_tier_read on public.%I as restrictive for select to authenticated using(exists(select 1 from public.spry_founders where user_id=(select auth.uid())) or exists(select 1 from public.spry_clients c where c.id=%I.client_id and c.service_tier=''implementation''))',t,t);
end loop; end $$;
-- Global CRM search uses typed parameters, not caller-built filter grammar.
create function public.spry_search_contacts(p_search text,p_stage text,p_offset integer) returns setof public.spry_contacts language sql security invoker set search_path='' as $$
 select * from public.spry_contacts c where (p_stage='all' or c.stage=p_stage) and (coalesce(p_search,'')='' or strpos(lower(c.name||' '||c.email||' '||c.company),lower(btrim(p_search)))>0) order by c.created_at desc,c.id asc limit 100 offset greatest(0,least(100000,p_offset));
$$;
alter table public.spry_orders add column stripe_payment_intent text unique;
create table public.spry_payment_exceptions (
 event_id text primary key, event_type text not null, provider_object text not null default '', payment_intent text, order_id uuid references public.spry_orders(id),
 state text not null default 'open' check(state in ('open','reviewed','suspended')), created_at timestamptz not null default now(), reviewed_at timestamptz, reviewer uuid, note text not null default '');
alter table public.spry_payment_exceptions enable row level security;
revoke all on public.spry_payment_exceptions from public,anon,authenticated;
grant all on public.spry_payment_exceptions to service_role;
-- Atomic association of successful checkout with its PaymentIntent.
create function public.spry_apply_payment_v2(p_order uuid,p_session text,p_amount integer,p_email text,p_intent text) returns uuid language plpgsql security invoker set search_path='' as $$
declare wid uuid; begin
 if p_intent is null or p_intent !~ '^pi_[A-Za-z0-9]+$' then raise exception 'invalid payment intent'; end if;
 wid:=public.spry_apply_payment(p_order,p_session,p_amount,p_email);
 update public.spry_orders set stripe_payment_intent=p_intent where id=p_order and (stripe_payment_intent is null or stripe_payment_intent=p_intent);
 if not found then raise exception 'payment intent mismatch'; end if;
 update public.spry_payment_exceptions set order_id=p_order where order_id is null and payment_intent=p_intent;
 return wid;
end $$;
create function public.spry_record_payment_exception(p_event text,p_type text,p_object text,p_intent text,p_order uuid) returns void language plpgsql security invoker set search_path='' as $$
declare oid uuid; begin
 if p_type not in ('charge.refunded','charge.dispute.created','charge.dispute.closed','checkout.session.expired','checkout.session.async_payment_failed') then raise exception 'unsupported event'; end if;
 select id into oid from public.spry_orders where (p_intent is not null and stripe_payment_intent=p_intent) or (p_order is not null and id=p_order and stripe_session=p_object) limit 1;
 insert into public.spry_payment_exceptions(event_id,event_type,provider_object,payment_intent,order_id) values(p_event,p_type,p_object,p_intent,oid) on conflict(event_id) do nothing;
end $$;
-- Human resolution only; no event can automatically grant entitlements. Suspension never deletes data.
create function public.spry_review_payment_exception(p_event text,p_action text,p_note text,p_actor uuid) returns void language plpgsql security invoker set search_path='' as $$
declare e public.spry_payment_exceptions%rowtype; wid uuid; begin
 if p_action not in ('reviewed','suspended') or length(btrim(p_note))<5 then raise exception 'invalid review'; end if;
 select * into e from public.spry_payment_exceptions where event_id=p_event for update;
 if not found or e.state<>'open' then raise exception 'exception not open'; end if;
 if p_action='suspended' then
 select c.client_id into wid from public.spry_contacts c join public.spry_orders o on o.contact_id=c.id where o.id=e.order_id;
 if wid is null then raise exception 'workspace not associated'; end if;
 update public.spry_clients set service_tier='suspended' where id=wid;
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'payment_exception_suspend',wid);
 end if;
 update public.spry_payment_exceptions set state=p_action,note=p_note,reviewed_at=now(),reviewer=p_actor where event_id=p_event;
end $$;
revoke all on function public.spry_search_contacts(text,text,integer),public.spry_apply_payment_v2(uuid,text,integer,text,text),public.spry_record_payment_exception(text,text,text,text,uuid),public.spry_review_payment_exception(text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.spry_search_contacts(text,text,integer),public.spry_apply_payment_v2(uuid,text,integer,text,text),public.spry_record_payment_exception(text,text,text,text,uuid),public.spry_review_payment_exception(text,text,text,uuid) to service_role;
commit;
