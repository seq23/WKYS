-- Fourth additive migration. Existing installed migrations are immutable.
begin;
create table public.spry_launch_settings(id boolean primary key default true check(id), campaigns_enabled boolean not null default false, sheet_backup_enabled boolean not null default true, started_at timestamptz not null default now());
insert into public.spry_launch_settings default values;
create table public.spry_campaign_templates(kind text primary key, marketing boolean not null, subject text not null check(length(subject) between 1 and 150), body text not null check(length(body) between 1 and 5000), enabled boolean not null default false, updated_at timestamptz not null default now());
insert into public.spry_campaign_templates(kind,marketing,subject,body) values
('inquiry_ack',false,'Your SPRY inquiry is received','Thank you for reaching out. Your inquiry is in our review queue. You can contact concierge@wekeepyouspry.com if your goals change.'),
('profile_results',false,'Your AI readiness next steps','Your readiness profile is recorded. Pick one repeatable task, measure how long it takes, and identify the information it needs. Compare that task to the priorities shown on your readiness profile.'),
('checkout_recovery',true,'Still considering your AI assessment?','If you are still considering the assessment, revisit the assessment page or ask concierge for assistance. No payment is required to ask a question.'),
('assessment_welcome',false,'Welcome to your SPRY assessment','Your assessment payment is recorded. Sign in to your private portal using the invitation or email login to begin.'),
('intake_received',false,'Your assessment intake is received','Your submitted information is in the assessment queue. Your blueprint will be reviewed before it is published.'),
('consultation',false,'Discuss your SPRY blueprint','Your reviewed blueprint is available. Open your private portal to see consultation booking options.'),
('implementation_consideration',true,'Putting your blueprint into practice','Your blueprint identifies opportunities to put into practice. If you want help with implementation, review your private portal or contact concierge.'),
('proposal_followup_1',true,'Questions about your SPRY proposal?','Your proposal is available in your private portal. Contact concierge if you want to discuss scope or timing.'),
('proposal_followup_2',true,'Review your implementation options','If your implementation goals have changed, contact concierge before making a decision. Review your proposal in your private portal.'),
('implementation_welcome',false,'Welcome to your SPRY implementation','Your implementation payment is recorded. Your private portal contains your project workspace and delivery information.'),
('milestone_complete',false,'A SPRY project milestone is complete','A project milestone has been marked complete. Review your private portal for the current project details.'),
('graduation',false,'Your SPRY engagement is marked complete','Your engagement is marked complete. Review your handover materials and contact concierge with questions.'),
('referral',true,'Know a business that could benefit from SPRY?','If you found your engagement useful, you are welcome to share wekeepyouspry.com with someone who may benefit. No obligation.'),
('long_term',true,'Revisit your AI priorities','Revisit one recurring workflow and decide whether it is still worth improving. If you want a tailored roadmap, the SPRY assessment is available.');
insert into public.spry_campaign_templates(kind,marketing,subject,body,enabled) values
('education_0',true,'Your next AI step','Start with one repeatable workflow, not a collection of disconnected tools.',true),
('education_1',true,'Make AI useful in your day','Map the tasks you repeat and the information you look up.',true),
('education_2',true,'Design your AI ecosystem','Choose tools that work together and preserve your ownership.',true),
('education_3',true,'What the SPRY assessment delivers','A personalized roadmap, tool recommendations, costs and a private strategy review.',true),
('education_4',true,'Ready for your AI opportunity assessment?','Start with the assessment before committing to implementation.',true),
('education_5',true,'Keep building AI capability','Revisit your goals and choose one practical improvement.',true);
create table public.spry_lifecycle_jobs(id uuid primary key default gen_random_uuid(), contact_id uuid not null references public.spry_contacts(id), kind text not null references public.spry_campaign_templates(kind), dedupe_key text not null unique, due_at timestamptz not null, state text not null default 'queued' check(state in ('queued','running','done','failed','skipped')), lease_id uuid, lease_until timestamptz, provider_id text unique, error_code text not null default '', updated_at timestamptz not null default now());
create index spry_lifecycle_due on public.spry_lifecycle_jobs(state,due_at);
create table public.spry_sheet_backup(event_id uuid primary key references public.spry_contact_events(id), state text not null default 'queued' check(state in ('queued','running','done','failed')), attempts integer not null default 0, next_at timestamptz not null default now(), lease_id uuid, lease_until timestamptz, error_code text not null default '', updated_at timestamptz not null default now());
create table public.spry_milestone_events(id uuid primary key default gen_random_uuid(), milestone_id uuid not null, client_id uuid not null references public.spry_clients(id), occurred_at timestamptz not null default now());
create function public.spry_milestone_event() returns trigger language plpgsql security definer set search_path='' as $$ begin
 if new.status='complete' and (tg_op='INSERT' or old.status is distinct from new.status) and not new.archived then insert into public.spry_milestone_events(milestone_id,client_id) values(new.id,new.client_id); end if; return new; end $$;
create trigger spry_milestone_event after insert or update of status on public.spry_portal_milestones for each row execute function public.spry_milestone_event();
alter table public.spry_prospect_evidence add column qualification jsonb not null default '{}', add column qualified_at timestamptz, add column qualification_state text not null default 'queued' check(qualification_state in ('queued','running','done','failed')), add column qualification_lease uuid, add column qualification_started_at timestamptz, add column qualification_error text not null default '';
create table public.spry_qualification_attempts(id uuid primary key default gen_random_uuid(), prospect_id uuid not null references public.spry_prospect_evidence(id), started_at timestamptz not null default now());
create index spry_qualification_attempts_started on public.spry_qualification_attempts(started_at);
create function public.spry_qualification_claim(p_id uuid default null) returns setof public.spry_prospect_evidence language plpgsql security invoker set search_path='' as $$ declare picked public.spry_prospect_evidence%rowtype; begin
 perform pg_advisory_xact_lock(73945103);
 update public.spry_prospect_evidence set qualification_state='failed',qualification_error='LEASE_EXPIRED_REVIEW',qualification_lease=null where qualification_state='running' and qualification_started_at<now()-interval '5 minutes';
 if (select count(*) from public.spry_qualification_attempts where started_at>now()-interval '1 day')>=10 then return; end if;
 with candidate as (select id from public.spry_prospect_evidence where state='candidate' and (p_id is null and qualification_state='queued' or p_id is not null and id=p_id and qualification_state in ('queued','failed','done')) order by discovered_at,id for update skip locked limit 1) update public.spry_prospect_evidence j set qualification_state='running',qualification_started_at=now(),qualification_lease=gen_random_uuid(),qualification_error='' from candidate where j.id=candidate.id returning j.* into picked;
 if picked.id is null then return; end if;
 insert into public.spry_qualification_attempts(prospect_id) values(picked.id);return next picked;
end $$;
revoke all on function public.spry_qualification_claim(uuid) from public,anon,authenticated;
grant execute on function public.spry_qualification_claim(uuid) to service_role;
-- Eligibility is re-evaluated immediately before send; no CRM stage can confer paid access.
create view public.spry_lifecycle_eligible with (security_invoker=true) as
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
 ('assessment_welcome','once',case when b.service_tier='assessment' and b.invite_status='sent' then b.assessment_paid end),
 ('intake_received','once',case when b.assessment_paid is not null and b.service_tier='assessment' and b.assessment_status in ('submitted','review') then b.assessment_updated end),
 ('consultation','once',case when b.assessment_paid is not null and b.service_tier='assessment' and b.assessment_status='published' then b.published_at+interval '2 days' end),
 ('implementation_consideration','once',case when b.assessment_paid is not null and b.implementation_paid is null and b.service_tier='assessment' and b.assessment_status='published' and not b.proposal_approved then b.published_at+interval '5 days' end),
 ('proposal_followup_1',coalesce(b.revision::text,'0'),case when b.assessment_paid is not null and b.implementation_paid is null and b.service_tier='assessment' and b.assessment_status='published' and b.proposal_approved then b.published_at+interval '3 days' end),
 ('proposal_followup_2',coalesce(b.revision::text,'0'),case when b.assessment_paid is not null and b.implementation_paid is null and b.service_tier='assessment' and b.assessment_status='published' and b.proposal_approved then b.published_at+interval '10 days' end),
 ('implementation_welcome','once',case when b.service_tier='implementation' and b.stage<>'graduated' then b.implementation_paid end),
 ('graduation','once',case when b.service_tier='implementation' and b.implementation_paid is not null and b.stage='graduated' then b.updated_at end),
 ('referral','once',case when b.service_tier='implementation' and b.implementation_paid is not null and b.stage='graduated' then b.updated_at+interval '7 days' end),
 ('long_term','once',case when b.assessment_paid is null and b.stage in ('new_inquiry','profile_completed','assessment_offered') then b.confirmed_at+interval '60 days' end)
 ) v(kind,key,due_at) union all select b.id,'milestone_complete',m.id::text,m.occurred_at,b.started_at,b.confirmed_at,b.unsubscribed_at from base b join public.spry_milestone_events m on m.client_id=b.client_id where b.service_tier='implementation' and b.implementation_paid is not null)
 select c.contact_id,c.kind,c.contact_id::text||':'||c.kind||':'||c.key as dedupe_key,c.due_at from candidates c join public.spry_campaign_templates t on t.kind=c.kind where c.due_at>=c.started_at and c.due_at<=now() and (not t.marketing or c.due_at>now()-interval '30 days') and t.enabled and (not t.marketing or (c.confirmed_at is not null and c.unsubscribed_at is null));
create function public.spry_lifecycle_claim() returns setof public.spry_lifecycle_jobs language plpgsql security invoker set search_path='' as $$ begin
 perform pg_advisory_xact_lock(73945102);
 update public.spry_lifecycle_jobs set state='failed',error_code='LEASE_EXPIRED_REVIEW',lease_id=null,lease_until=null,updated_at=now() where state='running' and lease_until<now();
 if not exists(select 1 from public.spry_launch_settings where id and campaigns_enabled) or not exists(select 1 from public.spry_automation_settings where id and not paused and email_enabled) then return; end if;
 insert into public.spry_lifecycle_jobs(contact_id,kind,dedupe_key,due_at) select contact_id,kind,dedupe_key,due_at from public.spry_lifecycle_eligible on conflict(dedupe_key) do nothing;
 update public.spry_lifecycle_jobs j set state='skipped',updated_at=now() where j.state='queued' and not exists(select 1 from public.spry_lifecycle_eligible e where e.dedupe_key=j.dedupe_key);
 if (select count(*) from public.spry_lifecycle_jobs where state in ('running','done') and updated_at>now()-interval '1 day')+(select count(*) from public.spry_marketing_jobs where state in ('running','done') and updated_at>now()-interval '1 day')>=50 then return; end if;
 return query with candidate as (select j.id from public.spry_lifecycle_jobs j join public.spry_campaign_templates t on t.kind=j.kind where j.state='queued' and (not t.marketing or exists(select 1 from public.spry_commercial_settings where id and marketing_enabled and length(btrim(mailing_address))>=10)) and (not t.marketing or (not exists(select 1 from public.spry_lifecycle_jobs p where p.contact_id=j.contact_id and p.state in ('running','done') and p.updated_at>now()-interval '1 day') and not exists(select 1 from public.spry_marketing_jobs p where p.contact_id=j.contact_id and p.state in ('running','done') and p.updated_at>now()-interval '1 day'))) order by j.due_at,j.id for update of j skip locked limit 1) update public.spry_lifecycle_jobs j set state='running',lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=now() from candidate where j.id=candidate.id returning j.*;
end $$;
create or replace function public.spry_marketing_claim() returns setof public.spry_marketing_jobs language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(73945102);
 update public.spry_marketing_jobs set state='failed',error_code='LEASE_EXPIRED_REVIEW',lease_id=null,lease_until=null,updated_at=now() where state='running' and lease_until<now();
 if not exists(select 1 from public.spry_commercial_settings where id and marketing_enabled and length(btrim(mailing_address))>=10) or (select paused from public.spry_automation_settings where id) then return; end if;
 update public.spry_marketing_jobs j set state='skipped',updated_at=now() where j.state='queued' and (exists(select 1 from public.spry_orders o where o.contact_id=j.contact_id and o.status='paid') or exists(select 1 from public.spry_contacts c where c.id=j.contact_id and (c.stage in ('closed','graduated','implementation') or c.service_email_opt_out)) or exists(select 1 from public.spry_marketing_preferences p where p.contact_id=j.contact_id and (p.unsubscribed_at is not null or p.suppressed_at is not null)));
 update public.spry_marketing_jobs j set state='skipped',updated_at=now() where j.state='queued' and exists(select 1 from public.spry_campaign_templates t where t.kind='education_'||j.step::text and not t.enabled);
 if (select count(*) from public.spry_marketing_jobs where state in ('done','running') and updated_at>now()-interval '1 day')+(select count(*) from public.spry_lifecycle_jobs where state in ('done','running') and updated_at>now()-interval '1 day')>=50 then return; end if;
 return query with candidate as (select j.id from public.spry_marketing_jobs j join public.spry_marketing_preferences p on p.contact_id=j.contact_id where j.state='queued' and j.due_at<=now() and p.confirmed_at is not null and p.unsubscribed_at is null and p.suppressed_at is null and exists(select 1 from public.spry_campaign_templates t where t.kind='education_'||j.step::text and t.enabled) and not exists(select 1 from public.spry_lifecycle_jobs l where l.contact_id=j.contact_id and l.state in ('done','running') and l.updated_at>now()-interval '1 day') and not exists(select 1 from public.spry_marketing_jobs earlier where earlier.contact_id=j.contact_id and earlier.step<j.step and (earlier.state not in ('done','skipped') or (earlier.state='done' and earlier.updated_at>now()-interval '1 day'))) order by j.due_at,j.id for update of j skip locked limit 1)
 update public.spry_marketing_jobs j set state='running',lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=now() from candidate where j.id=candidate.id returning j.*;
end $$;
-- The CRM capture and backup enqueue share one transaction. Google append is idempotent by event ID.
create function public.spry_queue_sheet_backup() returns trigger language plpgsql security invoker set search_path='' as $$ begin if new.kind='inquiry' and new.payload ? 'sheet_snapshot' then insert into public.spry_sheet_backup(event_id) values(new.id) on conflict do nothing; end if; return new; end $$;
create trigger spry_queue_sheet_backup after insert on public.spry_contact_events for each row execute function public.spry_queue_sheet_backup();
create function public.spry_sheet_claim() returns setof public.spry_sheet_backup language plpgsql security invoker set search_path='' as $$ begin
 if not exists(select 1 from public.spry_launch_settings where id and sheet_backup_enabled) or (select paused from public.spry_automation_settings where id) then return; end if;
 update public.spry_sheet_backup set state=case when attempts>=5 then 'failed' else 'queued' end,lease_id=null,lease_until=null,error_code='LEASE_EXPIRED',updated_at=now() where state='running' and lease_until<now();
 return query with candidate as(select event_id from public.spry_sheet_backup where state='queued' and next_at<=now() and attempts<5 order by next_at,event_id for update skip locked limit 1) update public.spry_sheet_backup j set state='running',attempts=attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=now() from candidate where j.event_id=candidate.event_id returning j.*;
end $$;
do $$ declare t text; begin foreach t in array array['spry_launch_settings','spry_campaign_templates','spry_lifecycle_jobs','spry_sheet_backup','spry_milestone_events','spry_qualification_attempts'] loop execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from public,anon,authenticated',t); execute format('grant all on public.%I to service_role',t); end loop; end $$;
revoke all on public.spry_lifecycle_eligible from public,anon,authenticated; grant select on public.spry_lifecycle_eligible to service_role;
revoke all on function public.spry_lifecycle_claim(),public.spry_sheet_claim(),public.spry_queue_sheet_backup(),public.spry_milestone_event() from public,anon,authenticated;
grant execute on function public.spry_lifecycle_claim(),public.spry_sheet_claim(),public.spry_queue_sheet_backup() to service_role;
do $$ declare t text; begin foreach t in array array['spry_launch_settings','spry_campaign_templates','spry_lifecycle_jobs','spry_sheet_backup'] loop execute format('create trigger spry_audit_mutation after insert or update or delete on public.%I for each row execute function spry_private.audit_mutation()',t); end loop; end $$;
commit;
