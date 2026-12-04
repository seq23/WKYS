-- P0.3 additive source remediation. Pause and drain both email lanes before applying.
begin;
do $$ begin
 if not coalesce((select paused from public.spry_automation_settings where id),false) or exists(select 1 from public.spry_automation_jobs where state='running') or exists(select 1 from public.spry_lifecycle_jobs where state='running') then raise exception 'pause and drain automation and lifecycle workers before P0.3'; end if;
end $$;
-- The API has already validated the intake schema and consent. Recheck paid membership,
-- status and optimistic revision at the transactional write boundary. Never revive a closed contact.
create function public.spry_save_p0_intake(p_client uuid,p_user uuid,p_revision integer,p_answers jsonb,p_submit boolean) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare c public.spry_contacts%rowtype; a public.spry_assessments%rowtype;
begin
 if p_user is null or p_revision is null or p_submit is null or jsonb_typeof(p_answers) is distinct from 'object' or octet_length(p_answers::text)>180000 then return null; end if;
 select * into c from public.spry_contacts where client_id=p_client for update;
 if not found or c.stage not in ('assessment_paid','intake_in_progress') then return null; end if;
 if not exists(select 1 from public.spry_memberships m where m.client_id=p_client and m.user_id=p_user) or not exists(select 1 from public.spry_clients w where w.id=p_client and w.service_tier<>'suspended') or not exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid') then return null; end if;
 select * into a from public.spry_assessments where client_id=p_client for update;
 if not found or a.status<>'intake' or a.revision<>p_revision then return null; end if;
 update public.spry_assessments set answers=p_answers,status=case when p_submit then 'submitted' else 'intake' end,ai_consent_at=case when p_submit then clock_timestamp() else null end,revision=revision+1,updated_at=clock_timestamp() where client_id=p_client returning * into a;
 update public.spry_contacts set stage=case when p_submit then 'intake_complete' else 'intake_in_progress' end,updated_at=clock_timestamp() where id=c.id;
 return jsonb_build_object('revision',a.revision,'status',a.status);
end $$;
revoke all on function public.spry_save_p0_intake(uuid,uuid,integer,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.spry_save_p0_intake(uuid,uuid,integer,jsonb,boolean) to service_role;
-- Retire never-attempted legacy notices for publications owned by the lifecycle lane.
-- Attempted/ambiguous historical deliveries are retained and suppress automatic resend.
update public.spry_automation_jobs j set state='skipped',error_code='LIFECYCLE_NOTICE_OWNS_DELIVERY',updated_at=now()
where j.kind='report_ready' and j.state='queued' and j.attempts=0 and exists(select 1 from public.spry_contacts c join public.spry_assessment_publications p on p.client_id=c.client_id cross join public.spry_blueprint_notice_config n where c.id=j.contact_id and n.id and p.published_at>=n.installed_at);
create or replace function public.spry_scan_jobs() returns void language sql security invoker set search_path='' as $$
 insert into public.spry_automation_jobs(kind,dedupe_key,contact_id,draft_revision)
 select 'assessment_draft','draft-v2:'||a.client_id,c.id,a.revision from public.spry_assessments a join public.spry_contacts c on c.client_id=a.client_id join public.spry_clients w on w.id=a.client_id
 where a.status='submitted' and a.ai_consent_at is not null and a.draft_status='idle' and w.service_tier<>'suspended' and c.stage<>'closed' and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid')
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
 and not exists(select 1 from public.spry_assessment_publications p cross join public.spry_blueprint_notice_config n where p.client_id=a.client_id and n.id and p.published_at>=n.installed_at)
 on conflict(dedupe_key) do nothing;
$$;
create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as
with base as (select c.*,a.status as assessment_status,a.proposal_approved,a.updated_at as assessment_updated,a.revision,w.service_tier,p.confirmed_at,p.unsubscribed_at,p.suppressed_at, s.started_at,
 (select min(created_at) from public.spry_contact_events e where e.contact_id=c.id and e.kind='inquiry' and not (e.payload ? 'original_received_at')) inquiry_at,
 (select min(created_at) from public.spry_contact_events e where e.contact_id=c.id and e.kind='profile') profile_at,
 (select min(paid_at) from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid') assessment_paid,
 (select min(paid_at) from public.spry_orders o where o.contact_id=c.id and o.kind='implementation' and o.status='paid') implementation_paid,
 exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='implementation' and o.paid_at is not null) implementation_ever_paid,
 (select min(created_at) from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='pending' and o.stripe_session is not null) checkout_at,
 (select published_at from public.spry_assessment_publications x where x.client_id=c.client_id) published_at
 from public.spry_contacts c left join public.spry_assessments a on a.client_id=c.client_id left join public.spry_clients w on w.id=c.client_id left join public.spry_marketing_preferences p on p.contact_id=c.id cross join public.spry_launch_settings s where s.id and c.stage<>'closed' and not c.service_email_opt_out and p.suppressed_at is null),
 candidates as (select b.id contact_id,v.kind,v.key,v.due_at,b.started_at,b.confirmed_at,b.unsubscribed_at from base b cross join lateral (values
 ('inquiry_ack','once',case when b.assessment_paid is null and not b.implementation_ever_paid and b.service_tier is distinct from 'implementation' then b.inquiry_at end),
 ('profile_results','once',case when b.assessment_paid is null and not b.implementation_ever_paid and b.service_tier is distinct from 'implementation' then b.profile_at end),
 ('checkout_recovery','once',case when b.assessment_paid is null and not b.implementation_ever_paid and b.service_tier is distinct from 'implementation' and b.checkout_at>now()-interval '24 hours' then b.checkout_at+interval '2 hours' end),
 ('assessment_welcome','once',case when b.service_tier='assessment' and b.invite_status='sent' and b.assessment_status='intake' then b.assessment_paid end),
 ('intake_received','once',case when b.assessment_paid is not null and b.service_tier='assessment' and b.assessment_status in ('submitted','review') then b.assessment_updated end),
 ('blueprint_ready','once',case when b.assessment_paid is not null and b.service_tier='assessment' and b.assessment_status='published' and b.published_at >= (select installed_at from public.spry_blueprint_notice_config where id) and b.invite_status='sent' and not exists(select 1 from public.spry_automation_jobs j where j.contact_id=b.id and j.kind='report_ready' and (j.state in ('running','done') or j.attempts>0 or nullif(j.receipt,'') is not null)) then b.published_at end),
 ('consultation','once',case when b.assessment_paid is not null and b.service_tier='assessment' and b.assessment_status='published' then b.published_at+interval '2 days' end),
 ('implementation_consideration','once',case when b.assessment_paid is not null and b.implementation_paid is null and b.service_tier='assessment' and b.assessment_status='published' and not b.proposal_approved then b.published_at+interval '5 days' end),
 ('proposal_followup_1',coalesce(b.revision::text,'0'),case when b.assessment_paid is not null and b.implementation_paid is null and b.service_tier='assessment' and b.assessment_status='published' and b.proposal_approved then b.published_at+interval '3 days' end),
 ('proposal_followup_2',coalesce(b.revision::text,'0'),case when b.assessment_paid is not null and b.implementation_paid is null and b.service_tier='assessment' and b.assessment_status='published' and b.proposal_approved then b.published_at+interval '10 days' end),
 ('implementation_welcome','once',case when b.service_tier='implementation' and b.stage<>'graduated' then b.implementation_paid end),
 ('graduation','once',case when b.service_tier='implementation' and b.implementation_paid is not null and b.stage='graduated' then b.updated_at end),
 ('referral','once',case when b.service_tier='implementation' and b.implementation_paid is not null and b.stage='graduated' then b.updated_at+interval '7 days' end),
 ('long_term','once',case when b.assessment_paid is null and not b.implementation_ever_paid and b.service_tier is distinct from 'implementation' and b.stage in ('new_inquiry','profile_completed','assessment_offered') then b.confirmed_at+interval '60 days' end)
 ) v(kind,key,due_at) union all select b.id,'milestone_complete',m.id::text,m.occurred_at,b.started_at,b.confirmed_at,b.unsubscribed_at from base b join public.spry_milestone_events m on m.client_id=b.client_id where b.service_tier='implementation' and b.implementation_paid is not null)
 select c.contact_id,c.kind,c.contact_id::text||':'||c.kind||':'||c.key as dedupe_key,c.due_at from candidates c join public.spry_campaign_templates t on t.kind=c.kind where c.due_at>=c.started_at and c.due_at<=now() and (not t.marketing or c.due_at>now()-interval '30 days') and t.enabled and (not t.marketing or (c.confirmed_at is not null and c.unsubscribed_at is null));
commit;
