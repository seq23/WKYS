begin;
create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as
with base as (select c.*,a.status as assessment_status,a.proposal_approved,a.updated_at as assessment_updated,a.revision,w.service_tier,p.confirmed_at,p.unsubscribed_at,p.suppressed_at, s.started_at,
 (select min(created_at) from public.spry_contact_events e where e.contact_id=c.id and e.kind='inquiry' and not (e.payload ? 'original_received_at')) inquiry_at,
 (select min(created_at) from public.spry_contact_events e where e.contact_id=c.id and e.kind='profile') profile_at,
 (select min(paid_at) from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid') assessment_paid,
 (select min(paid_at) from public.spry_orders o where o.contact_id=c.id and o.kind='implementation' and o.status='paid') implementation_paid,
 (select min(created_at) from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='pending' and o.stripe_session is not null) checkout_at,
 (select published_at from public.spry_assessment_publications x where x.client_id=c.client_id) published_at
 from public.spry_contacts c left join public.spry_assessments a on a.client_id=c.client_id left join public.spry_clients w on w.id=c.client_id left join public.spry_marketing_preferences p on p.contact_id=c.id cross join public.spry_launch_settings s where s.id and c.stage<>'closed' and not c.service_email_opt_out and p.suppressed_at is null),
 candidates as (select b.id contact_id,v.kind,v.key,v.due_at,b.started_at,b.confirmed_at,b.unsubscribed_at from base b cross join lateral (values
 ('inquiry_ack','once',case when b.assessment_paid is null then b.inquiry_at end),
 ('profile_results','once',case when b.assessment_paid is null then b.profile_at end),
 ('checkout_recovery','once',case when b.assessment_paid is null and b.checkout_at>now()-interval '24 hours' then b.checkout_at+interval '2 hours' end),
 ('assessment_welcome','once',case when b.service_tier='assessment' and b.invite_status='sent' and b.assessment_status='intake' then b.assessment_paid end),
 ('intake_received','once',case when b.assessment_paid is not null and b.service_tier='assessment' and b.assessment_status in ('submitted','review') then b.assessment_updated end),
 ('blueprint_ready','once',case when b.assessment_paid is not null and b.service_tier='assessment' and b.assessment_status='published' and b.published_at >= (select installed_at from public.spry_blueprint_notice_config where id) then b.published_at end),
 ('consultation','once',case when b.assessment_paid is not null and b.service_tier='assessment' and b.assessment_status='published' and not exists(
 select 1 from public.spry_cal_bookings cb where cb.contact_id=b.id and cb.kind='strategy' and cb.state='confirmed' and cb.publication_at=b.published_at
 and exists(select 1 from public.spry_invitation_access_evidence ae where ae.contact_id=b.id)
 ) then b.published_at+interval '2 days' end),
 ('implementation_consideration','once',case when b.assessment_paid is not null and b.implementation_paid is null and b.service_tier='assessment' and b.assessment_status='published' and not b.proposal_approved then b.published_at+interval '5 days' end),
 ('proposal_followup_1',coalesce(b.revision::text,'0'),case when b.assessment_paid is not null and b.implementation_paid is null and b.service_tier='assessment' and b.assessment_status='published' and b.proposal_approved then b.published_at+interval '3 days' end),
 ('proposal_followup_2',coalesce(b.revision::text,'0'),case when b.assessment_paid is not null and b.implementation_paid is null and b.service_tier='assessment' and b.assessment_status='published' and b.proposal_approved then b.published_at+interval '10 days' end),
 ('implementation_welcome','once',case when b.service_tier='implementation' and b.stage<>'graduated' then b.implementation_paid end),
 ('graduation','once',case when b.service_tier='implementation' and b.implementation_paid is not null and b.stage='graduated' then b.updated_at end),
 ('referral','once',case when b.service_tier='implementation' and b.implementation_paid is not null and b.stage='graduated' then b.updated_at+interval '7 days' end),
 ('long_term','once',case when b.assessment_paid is null and b.stage in ('new_inquiry','profile_completed','assessment_offered') then b.confirmed_at+interval '60 days' end)
 ) v(kind,key,due_at) union all select b.id,'milestone_complete',m.id::text,m.occurred_at,b.started_at,b.confirmed_at,b.unsubscribed_at from base b join public.spry_milestone_events m on m.client_id=b.client_id where b.service_tier='implementation' and b.implementation_paid is not null)
 select c.contact_id,c.kind,c.contact_id::text||':'||c.kind||':'||c.key as dedupe_key,c.due_at from candidates c join public.spry_campaign_templates t on t.kind=c.kind where c.due_at>=c.started_at and c.due_at<=now() and (not t.marketing or c.due_at>now()-interval '30 days') and t.enabled and (not t.marketing or (c.confirmed_at is not null and c.unsubscribed_at is null));
create or replace function public.spry_lifecycle_claim() returns setof public.spry_lifecycle_jobs language plpgsql security invoker set search_path='' as $$ begin
 perform pg_advisory_xact_lock(73945102);
 update public.spry_lifecycle_jobs set state='failed',error_code='LEASE_EXPIRED_REVIEW',lease_id=null,lease_until=null,updated_at=now() where state='running' and lease_until<now();
 if not exists(select 1 from public.spry_launch_settings where id and campaigns_enabled) or not exists(select 1 from public.spry_automation_settings where id and not paused and email_enabled) then return; end if;
 insert into public.spry_lifecycle_jobs(contact_id,kind,dedupe_key,due_at) select contact_id,kind,dedupe_key,due_at from public.spry_lifecycle_eligible on conflict(dedupe_key) do nothing;
 -- Resume only previously suppressed, never attempted consultation jobs.
 update public.spry_lifecycle_jobs j set state='queued',updated_at=now()
 where j.kind='consultation' and j.state='skipped' and j.attempts=0
 and not exists(select 1 from public.spry_lifecycle_payloads p where p.job_id=j.id)
 and exists(select 1 from public.spry_lifecycle_eligible e where e.dedupe_key=j.dedupe_key);
 update public.spry_lifecycle_jobs j set state='skipped',updated_at=now() where j.state='queued' and not exists(select 1 from public.spry_lifecycle_eligible e where e.dedupe_key=j.dedupe_key);
 if (select count(*) from public.spry_lifecycle_jobs where state in ('running','done') and updated_at>now()-interval '1 day')+(select count(*) from public.spry_marketing_jobs where state in ('running','done') and updated_at>now()-interval '1 day')>=50 then return; end if;
 return query with candidate as (select j.id from public.spry_lifecycle_jobs j join public.spry_campaign_templates t on t.kind=j.kind where j.state='queued' and j.due_at<=now() and j.attempts=0 and t.enabled and (not t.marketing or exists(select 1 from public.spry_commercial_settings where id and marketing_enabled and length(btrim(mailing_address))>=10)) and (not t.marketing or (not exists(select 1 from public.spry_lifecycle_jobs p where p.contact_id=j.contact_id and p.state in ('running','done') and p.updated_at>now()-interval '1 day') and not exists(select 1 from public.spry_marketing_jobs p where p.contact_id=j.contact_id and p.state in ('running','done') and p.updated_at>now()-interval '1 day'))) order by (j.kind='blueprint_ready') desc,j.due_at,j.id for update of j skip locked limit 1) update public.spry_lifecycle_jobs j set state='running',attempts=j.attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=now() from candidate where j.id=candidate.id returning j.*;
end $$;

create function public.spry_cal_scheduled_summary() returns jsonb
language sql security invoker set search_path='' as $$
 select jsonb_build_object('window_days',30,'rows',coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb))
 from (select kind,count(*) as bookings,round(sum(extract(epoch from (ends_at-starts_at)))/60)::bigint as scheduled_minutes
 from public.spry_cal_bookings where state='confirmed' and starts_at>=now()-interval '30 days' and starts_at<=now()
 group by kind) x;
$$;
revoke all on function public.spry_cal_scheduled_summary() from public,anon,authenticated;
grant execute on function public.spry_cal_scheduled_summary() to service_role;
commit;
