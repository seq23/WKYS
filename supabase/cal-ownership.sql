begin;
create table public.spry_cal_ownership (
 uid text primary key references public.spry_cal_bookings(uid),
 contact_id uuid not null references public.spry_contacts(id),
 user_id uuid not null,
 publication_at timestamptz not null,
 verified_at timestamptz not null default now()
);
alter table public.spry_cal_ownership enable row level security;
revoke all on public.spry_cal_ownership from public,anon,authenticated,service_role;
grant select on public.spry_cal_ownership to service_role;
create function public.spry_bind_cal_booking(p_client uuid,p_user uuid,p_uid text)
returns boolean language plpgsql security definer set search_path='' as $$
declare cid uuid; pub timestamptz;
begin
 perform pg_advisory_xact_lock(73945102);
 select c.id,x.published_at into strict cid,pub
 from public.spry_contacts c
 join public.spry_memberships m on m.client_id=c.client_id and m.user_id=p_user
 join auth.users u on u.id=m.user_id and lower(u.email)=lower(c.email) and u.email_confirmed_at is not null
 join public.spry_assessment_publications x on x.client_id=c.client_id
 join public.spry_assessments a on a.client_id=c.client_id and a.status='published'
 join public.spry_clients cl on cl.id=c.client_id and cl.service_tier<>'suspended'
 where c.client_id=p_client and c.stage<>'closed'
 and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid');
 if not exists(select 1 from public.spry_cal_bookings b where b.uid=p_uid and b.contact_id=cid and b.kind='strategy' and b.publication_at=pub and b.state='confirmed' and b.ends_at>now()) then return false; end if;
 insert into public.spry_cal_ownership(uid,contact_id,user_id,publication_at) values(p_uid,cid,p_user,pub) on conflict(uid) do nothing;
 return exists(select 1 from public.spry_cal_ownership o where o.uid=p_uid and o.contact_id=cid and o.user_id=p_user and o.publication_at=pub);
exception when no_data_found or too_many_rows then return false;
end $$;
revoke all on function public.spry_bind_cal_booking(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.spry_bind_cal_booking(uuid,uuid,text) to service_role;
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
 and exists(select 1 from public.spry_cal_ownership ow where ow.uid=cb.uid and ow.contact_id=b.id and ow.publication_at=b.published_at)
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
commit;
