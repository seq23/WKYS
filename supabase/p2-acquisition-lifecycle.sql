-- Apply after p2-acquisition-attribution.sql; pause and drain the existing workers first.
-- Reuse the lifecycle queue, templates, leases, payload binding and signed delivery receipts.
begin;
alter table public.spry_lifecycle_jobs add column p2_preflight_retries integer not null default 0 check(p2_preflight_retries between 0 and 2);
insert into public.spry_campaign_templates(kind,marketing,subject,body,enabled) values
 ('p2_diagnostic',true,'Your next practical AI step','Use the result of your free tool to choose one reversible workflow. Record its baseline and acceptance criteria before investing. A personalized $1,500 SPRY AI Blueprint can help you prioritize and plan implementation.',false),
 ('p2_sample',true,'See how an AI Blueprint is structured','Look through the short fictional previews of the Blueprint and the Workbook, section by section.

Then write down the one result you want from your own first 30 days, and the number that would show it. That is what to measure any plan against.',false),
 ('p2_checkout',true,'Considering your SPRY AI Blueprint?','If you are still considering a Blueprint, review the offer and sample previews. No action is required. Contact our concierge if you have questions.',false),
 ('p2_upgrade',true,'Your implementation options','Your approved Blueprint and implementation proposal are available in your private portal. Self-service remains an option; if you want help, review your approved scope and contact concierge. No additional purchase is required.',false);
-- Never re-enable consultation promotions; correct legacy education copy without changing its activation.
update public.spry_campaign_templates set enabled=false where kind='consultation';
update public.spry_campaign_templates set subject='What the SPRY AI Blueprint delivers',body='A personalized, independently AI-reviewed and human-approved implementation plan, including 19 core sections and an AI-ready self-service handoff.' where kind='education_3';
-- A capture is evidence of a submitted profile, not verified search visibility or a verified click.
create view public.spry_p2_acquisition_eligible with (security_invoker=true) as
with base as (
 select c.id,c.client_id,c.stage,w.service_tier,p.confirmed_at,s.started_at,
  (select min(e.created_at) from public.spry_contact_events e where e.contact_id=c.id and e.kind='profile' and e.payload->>'marketing'='true' and e.payload->'diagnostic'->>'tool' in ('ai-readiness-assessment','ai-roi-calculator','ai-time-savings-audit','build-your-ai-team','ai-ecosystem-builder','industry-ai-opportunity-audit','discover')) diagnostic_at,
  (select min(e.created_at) from public.spry_contact_events e where e.contact_id=c.id and e.kind='profile' and e.payload->>'marketing'='true' and e.payload->'attribution'->>'landing' in ('/sample-blueprint','/sample-blueprint/')) sample_at,
  (select min(o.created_at) from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='pending' and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null and o.provider_canceled_at is null and not exists(select 1 from public.spry_payment_exceptions x where x.order_id=o.id)) checkout_at,
  not exists(select 1 from public.spry_orders o where o.contact_id=c.id and (o.status in ('paid','comped','refunded','canceled') or o.paid_at is not null)) prospect,
  (select max(j.updated_at) from public.spry_lifecycle_jobs j join public.spry_lifecycle_delivery_receipts d on d.id=j.id where j.contact_id=c.id and j.kind='blueprint_ready' and d.delivery_status='delivered') delivered_at,
  exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid' and left(o.stripe_session,8)='cs_live_' and o.paid_at is not null) buyer,
  exists(select 1 from public.spry_assessments a join public.spry_assessment_publications pub on pub.client_id=a.client_id join public.spry_blueprint_current cur on cur.client_id=a.client_id join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision) join public.spry_blueprint_approvals ap on (ap.client_id,ap.revision)=(r.client_id,r.revision) where a.client_id=c.client_id and a.status='published' and a.proposal_approved and r.state='published' and ap.mechanism='OWNER' and ap.actor is not null and pub.report_sha256=r.report_sha256 and length(btrim(pub.proposal))>0 and pub.proposal=r.proposal and exists(select 1 from public.spry_blueprint_scope_attestations att where (att.client_id,att.proposal_revision)=(r.client_id,r.revision) and att.authorization_verified and att.dependencies_resolved and att.bounded and not att.unsafe and not att.unsupported and not att.self_service)) approved_proposal
 from public.spry_contacts c join public.spry_marketing_preferences p on p.contact_id=c.id cross join public.spry_launch_settings s left join public.spry_clients w on w.id=c.client_id
 where s.id and p.confirmed_at is not null and p.unsubscribed_at is null and p.suppressed_at is null and p.unsubscribe_token is not null and not c.service_email_opt_out and c.stage not in ('closed','graduated','implementation') and w.service_tier is distinct from 'suspended'
 and not exists(select 1 from public.spry_payment_holds h where h.client_id=c.client_id and h.state in ('active','manual'))
 and not exists(select 1 from public.spry_blueprint_holds h where h.client_id=c.client_id)
), candidates as (
 select b.id contact_id,v.kind,greatest(v.event_at,b.confirmed_at)+v.delay due_at,b.started_at from base b cross join lateral (values
 ('p2_diagnostic',case when b.prospect then b.diagnostic_at end,interval '1 day'),
 ('p2_sample',case when b.prospect then b.sample_at end,interval '3 days'),
 ('p2_checkout',case when b.prospect then b.checkout_at end,interval '24 hours'),
 ('p2_upgrade',case when b.buyer and b.service_tier='assessment' and b.approved_proposal and not exists(select 1 from public.spry_orders o where o.contact_id=b.id and o.kind='implementation') then b.delivered_at end,interval '5 days')
 ) v(kind,event_at,delay) where v.event_at is not null and v.event_at>=b.started_at
)
select c.contact_id,c.kind,c.contact_id::text||':'||c.kind||':once' as dedupe_key,c.due_at from candidates c join public.spry_campaign_templates t on t.kind=c.kind and t.marketing and t.enabled where c.due_at<=now() and c.due_at>now()-interval '14 days';
revoke all on public.spry_p2_acquisition_eligible from public,anon,authenticated;
grant select on public.spry_p2_acquisition_eligible to service_role;
-- Preserve every previous transactional route. Replace legacy promotional routes only when
-- their new equivalent is explicitly enabled, so they cannot send twice for the same journey.
do $$ declare prior text;begin
 prior:=regexp_replace(pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,true),';[[:space:]]*$','');
 if prior is null then raise exception 'Existing lifecycle eligibility view required';end if;
 execute 'create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as select e.* from ('||prior||') e where e.kind<>''consultation'' and not (e.kind=''checkout_recovery'' and exists(select 1 from public.spry_campaign_templates t where t.kind=''p2_checkout'' and t.enabled)) and not (e.kind in (''implementation_consideration'',''proposal_followup_1'',''proposal_followup_2'') and exists(select 1 from public.spry_campaign_templates t where t.kind=''p2_upgrade'' and t.enabled)) union all select * from public.spry_p2_acquisition_eligible';
end $$;
-- Shared promotional cap. Count unresolved potentially dispatched attempts conservatively.
-- Called while the existing claim functions hold the same advisory lock.
create function public.spry_promo_capacity(p_contact uuid) returns boolean language sql stable security invoker set search_path='' as $$
 with sends as (
 select j.updated_at sent_at from public.spry_lifecycle_jobs j join public.spry_campaign_templates t on t.kind=j.kind and t.marketing where j.contact_id=p_contact and (j.state in ('running','done') or (j.state='failed' and exists(select 1 from public.spry_lifecycle_payloads p where p.job_id=j.id)))
 union all select j.updated_at from public.spry_marketing_jobs j where j.contact_id=p_contact and j.state in ('running','done','failed')
 ) select not exists(select 1 from sends where sent_at>now()-interval '72 hours') and (select count(*) from sends where sent_at>now()-interval '14 days')<3;
$$;
revoke all on function public.spry_promo_capacity(uuid) from public,anon,authenticated;
grant execute on function public.spry_promo_capacity(uuid) to service_role;
-- Retry only an explicitly pre-provider checkout status read, never a possibly accepted email.
create function public.spry_p2_retry_preflight(p_id uuid,p_lease uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.spry_lifecycle_jobs j set state='queued',attempts=0,p2_preflight_retries=j.p2_preflight_retries+1,due_at=now()+make_interval(mins=>10*(j.p2_preflight_retries+1)),lease_id=null,lease_until=null,error_code='PREFLIGHT_RETRY',updated_at=now() where j.id=p_id and j.lease_id=p_lease and j.lease_until>now() and j.state='running' and j.kind='p2_checkout' and j.attempts=1 and j.p2_preflight_retries<2 and j.provider_id is null and not exists(select 1 from public.spry_lifecycle_payloads p where p.job_id=j.id);
 return found;
end $$;
revoke all on function public.spry_p2_retry_preflight(uuid,uuid) from public,anon,authenticated;
grant execute on function public.spry_p2_retry_preflight(uuid,uuid) to service_role;
create or replace function public.spry_lifecycle_claim() returns setof public.spry_lifecycle_jobs language plpgsql security invoker set search_path='' as $$ begin
 perform pg_advisory_xact_lock(73945102);
 update public.spry_lifecycle_jobs set state='failed',error_code='LEASE_EXPIRED_REVIEW',lease_id=null,lease_until=null,updated_at=now() where state='running' and lease_until<now();
 if not exists(select 1 from public.spry_launch_settings where id and campaigns_enabled) or not exists(select 1 from public.spry_automation_settings where id and not paused and email_enabled) then return; end if;
 insert into public.spry_lifecycle_jobs(contact_id,kind,dedupe_key,due_at) select contact_id,kind,dedupe_key,due_at from public.spry_lifecycle_eligible on conflict(dedupe_key) do nothing;
 update public.spry_lifecycle_jobs j set state='skipped',updated_at=now() where j.state='queued' and not exists(select 1 from public.spry_lifecycle_eligible e where e.dedupe_key=j.dedupe_key);
 if (select count(*) from public.spry_lifecycle_jobs where state in ('running','done') and updated_at>now()-interval '1 day')+(select count(*) from public.spry_marketing_jobs where state in ('running','done') and updated_at>now()-interval '1 day')>=50 then return; end if;
 return query with candidate as (select j.id from public.spry_lifecycle_jobs j join public.spry_campaign_templates t on t.kind=j.kind where j.state='queued' and j.due_at<=now() and j.attempts=0 and t.enabled and (not t.marketing or exists(select 1 from public.spry_commercial_settings where id and marketing_enabled and length(btrim(mailing_address))>=10)) and (not t.marketing or public.spry_promo_capacity(j.contact_id)) and (not t.marketing or (not exists(select 1 from public.spry_lifecycle_jobs p where p.contact_id=j.contact_id and p.state in ('running','done') and p.updated_at>now()-interval '1 day') and not exists(select 1 from public.spry_marketing_jobs p where p.contact_id=j.contact_id and p.state in ('running','done') and p.updated_at>now()-interval '1 day'))) order by (j.kind='blueprint_ready') desc,j.due_at,j.id for update of j skip locked limit 1) update public.spry_lifecycle_jobs j set state='running',attempts=j.attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=now() from candidate where j.id=candidate.id returning j.*;
end $$;
create or replace function public.spry_marketing_claim() returns setof public.spry_marketing_jobs language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(73945102);
 update public.spry_marketing_jobs set state='failed',error_code='LEASE_EXPIRED_REVIEW',lease_id=null,lease_until=null,updated_at=now() where state='running' and lease_until<now();
 if not exists(select 1 from public.spry_commercial_settings where id and marketing_enabled and length(btrim(mailing_address))>=10) or not exists(select 1 from public.spry_automation_settings where id and not paused and email_enabled) then return; end if;
 update public.spry_marketing_jobs j set state='skipped',updated_at=now() where j.state='queued' and (exists(select 1 from public.spry_orders o where o.contact_id=j.contact_id and (o.status in ('paid','comped','refunded','canceled') or o.paid_at is not null)) or exists(select 1 from public.spry_contacts c where c.id=j.contact_id and (c.stage in ('closed','graduated','implementation') or c.service_email_opt_out)) or exists(select 1 from public.spry_marketing_preferences p where p.contact_id=j.contact_id and (p.unsubscribed_at is not null or p.suppressed_at is not null)));
 update public.spry_marketing_jobs j set state='skipped',updated_at=now() where j.state='queued' and exists(select 1 from public.spry_campaign_templates t where t.kind='education_'||j.step::text and not t.enabled);
 if (select count(*) from public.spry_marketing_jobs where state in ('done','running') and updated_at>now()-interval '1 day')+(select count(*) from public.spry_lifecycle_jobs where state in ('done','running') and updated_at>now()-interval '1 day')>=50 then return; end if;
 return query with candidate as (select j.id from public.spry_marketing_jobs j join public.spry_marketing_preferences p on p.contact_id=j.contact_id where j.state='queued' and j.due_at<=now() and public.spry_promo_capacity(j.contact_id) and not exists(select 1 from public.spry_p2_acquisition_eligible a where a.contact_id=j.contact_id and a.kind in ('p2_diagnostic','p2_sample','p2_checkout')) and not exists(select 1 from public.spry_lifecycle_jobs a where a.contact_id=j.contact_id and a.kind in ('p2_diagnostic','p2_sample','p2_checkout') and (a.state in ('running','done') or exists(select 1 from public.spry_lifecycle_payloads p where p.job_id=a.id))) and p.confirmed_at is not null and p.unsubscribed_at is null and p.suppressed_at is null and exists(select 1 from public.spry_campaign_templates t where t.kind='education_'||j.step::text and t.enabled) and not exists(select 1 from public.spry_lifecycle_jobs l where l.contact_id=j.contact_id and l.state in ('done','running') and l.updated_at>now()-interval '1 day') and not exists(select 1 from public.spry_marketing_jobs earlier where earlier.contact_id=j.contact_id and earlier.step<j.step and (earlier.state not in ('done','skipped') or (earlier.state='done' and earlier.updated_at>now()-interval '1 day'))) order by j.due_at,j.id for update of j skip locked limit 1)
 update public.spry_marketing_jobs j set state='running',lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=now() from candidate where j.id=candidate.id returning j.*;
end $$;
create function public.spry_p2_checkout_current(p_contact uuid,p_order uuid,p_session text) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.spry_p2_acquisition_eligible a join public.spry_orders o on o.contact_id=a.contact_id where a.contact_id=p_contact and a.kind='p2_checkout' and o.id=p_order and o.status='pending' and o.kind='assessment' and o.stripe_session=p_session and left(p_session,8)='cs_live_' and o.blueprint_test_promotion_id is null and o.provider_canceled_at is null and not exists(select 1 from public.spry_payment_exceptions x where x.order_id=o.id));
$$;
revoke all on function public.spry_p2_checkout_current(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.spry_p2_checkout_current(uuid,uuid,text) to service_role;
create function public.spry_p2_lifecycle_version() returns integer language sql immutable set search_path='' as $$ select 1 $$;
revoke all on function public.spry_p2_lifecycle_version() from public,anon,authenticated;
grant execute on function public.spry_p2_lifecycle_version() to service_role;
commit;
