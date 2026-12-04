-- P3 bounded sample-followup subject experiment. No new email or send path.
-- One explicitly authorized experiment at a time; original template is never mutated.
begin;
create table public.spry_p3_experiments (
 id uuid primary key default gen_random_uuid(), actor uuid not null references auth.users(id),
 state text not null default 'active' check(state in ('active','stopped')),
 started_at timestamptz not null default clock_timestamp(), stopped_at timestamptz,
 stop_reason text check(stop_reason in ('owner_stop','time_limit','assignment_limit','template_changed','complaint','bounce_guardrail')),
 control_subject text not null, control_body text not null,
 baseline jsonb not null check(jsonb_typeof(baseline)='object'),
 check((state='active' and stopped_at is null and stop_reason is null) or (state='stopped' and stopped_at is not null and stop_reason is not null))
);
create unique index spry_p3_one_active_experiment on public.spry_p3_experiments(state) where state='active';
create table public.spry_p3_experiment_assignments (
 experiment_id uuid not null references public.spry_p3_experiments(id),
 job_id uuid primary key references public.spry_lifecycle_jobs(id),
 contact_id uuid not null references public.spry_contacts(id),
 arm text not null check(arm in ('control','variant')), assigned_at timestamptz not null default clock_timestamp(),
 unique(experiment_id,contact_id)
);
alter table public.spry_p3_experiments enable row level security;
alter table public.spry_p3_experiment_assignments enable row level security;
revoke all on public.spry_p3_experiments,public.spry_p3_experiment_assignments from public,anon,authenticated,service_role;
grant select,insert,update on public.spry_p3_experiments to service_role;
grant select,insert on public.spry_p3_experiment_assignments to service_role;

-- Private baseline from actual, mature, delivered sample messages with the same subject.
-- No opens/pixels or conversion inference from missing delivery evidence.
create function public.spry_p3_experiment_baseline() returns jsonb language sql stable security invoker set search_path='' as $$
 with cohort as (
 select j.contact_id,p.bound_at from public.spry_lifecycle_jobs j
 join public.spry_lifecycle_payloads p on p.job_id=j.id
 join public.spry_lifecycle_delivery_receipts d on d.id=j.id
 join public.spry_campaign_templates t on t.kind=j.kind
 where j.kind='p2_sample' and d.delivery_status='delivered' and t.marketing and t.enabled
 and p.payload::jsonb->>'subject'=t.subject and left(p.payload::jsonb->>'text',length(t.body)+2)=t.body||E'\n\n'
 and p.bound_at>=now()-interval '35 days' and p.bound_at<=now()-interval '7 days'
 and not exists(select 1 from public.spry_p3_experiment_assignments a where a.job_id=j.id)
 ), totals as (
 select count(distinct contact_id) as delivered_contacts,
 count(distinct date_trunc('day',bound_at at time zone 'UTC')) as observed_days,
 count(distinct contact_id) filter(where exists(select 1 from public.spry_orders o where o.contact_id=cohort.contact_id and o.kind='assessment' and o.status='paid' and o.paid_at>=cohort.bound_at and o.paid_at<cohort.bound_at+interval '7 days' and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null)) as subsequent_live_paid_contacts
 from cohort)
 select to_jsonb(totals)||jsonb_build_object('lookback_days',35,'outcome_days',7,'minimum_contacts',100,'minimum_observed_days',14,'ready',delivered_contacts>=100 and observed_days>=14) from totals;
$$;

-- A single serialized guard used by both scheduler and send-time binding.
-- Rollback means no further experimental subjects; already-bound messages cannot be recalled.
create function public.spry_p3_experiment_guard() returns text language plpgsql security invoker set search_path='' as $$
declare x public.spry_p3_experiments%rowtype; n integer; b integer; complaints integer; reason text;
begin
 perform pg_advisory_xact_lock(73945194);
 select * into x from public.spry_p3_experiments where state='active' for update;
 if not found then return 'idle';end if;
 select count(*),count(*) filter(where d.delivery_status='bounced'),count(*) filter(where d.delivery_status='complained') into n,b,complaints
 from public.spry_p3_experiment_assignments a left join public.spry_lifecycle_delivery_receipts d on d.id=a.job_id where a.experiment_id=x.id;
 if complaints>0 then reason:='complaint';
 elsif n>=20 and b::numeric/n>0.05 then reason:='bounce_guardrail';
 elsif x.started_at<=now()-interval '14 days' then reason:='time_limit';
 elsif n>=200 then reason:='assignment_limit';
 elsif not exists(select 1 from public.spry_campaign_templates where kind='p2_sample' and marketing and enabled and subject=x.control_subject and body=x.control_body) then reason:='template_changed';end if;
 if reason is null then return 'active';end if;
 update public.spry_p3_experiments set state='stopped',stopped_at=clock_timestamp(),stop_reason=reason where id=x.id;
 return reason;
end $$;

create function public.spry_p3_experiment_start(p_actor uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare b jsonb; t public.spry_campaign_templates%rowtype; x uuid;
begin
 perform pg_advisory_xact_lock(73945194);
 if not exists(select 1 from public.spry_blueprint_owners where user_id=p_actor) or not exists(select 1 from public.spry_founders where user_id=p_actor) then raise exception 'owner required';end if;
 perform public.spry_p3_experiment_guard();
 if exists(select 1 from public.spry_p3_experiments where state='active' or stopped_at>now()-interval '7 days') then return jsonb_build_object('started',false,'reason','active_or_outcome_window');end if;
 select * into t from public.spry_campaign_templates where kind='p2_sample' and marketing and enabled;
 if not found or t.subject='Preview the 19 sections of your AI Blueprint' then return jsonb_build_object('started',false,'reason','control_template_unavailable');end if;
 if not exists(select 1 from public.spry_automation_settings where id and not paused and email_enabled) or not exists(select 1 from public.spry_launch_settings where id and campaigns_enabled) or not exists(select 1 from public.spry_commercial_settings where id and marketing_enabled) then return jsonb_build_object('started',false,'reason','marketing_paused');end if;
 b:=public.spry_p3_experiment_baseline();if b->>'ready'<>'true' then return jsonb_build_object('started',false,'reason','insufficient_baseline','baseline',b);end if;
 insert into public.spry_p3_experiments(actor,control_subject,control_body,baseline) values(p_actor,t.subject,t.body,b) returning id into x;
 return jsonb_build_object('started',true,'id',x);
end $$;
create function public.spry_p3_experiment_stop(p_actor uuid,p_id uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(73945194);
 if not exists(select 1 from public.spry_blueprint_owners where user_id=p_actor) or not exists(select 1 from public.spry_founders where user_id=p_actor) then return false;end if;
 update public.spry_p3_experiments set state='stopped',stopped_at=clock_timestamp(),stop_reason='owner_stop' where id=p_id and state='active';
 return found;
end $$;

-- Bound payload is exactly the bytes the existing sender receives and sends.
-- Calls the existing consent/lease/eligibility gate; inserts assignment only after binding.
create function public.spry_p3_bind_sample_payload(p_id uuid,p_lease uuid,p_payload text) returns text language plpgsql security invoker set search_path='' as $$
declare j public.spry_lifecycle_jobs%rowtype; x public.spry_p3_experiments%rowtype; arm text; actual text:=p_payload; payload jsonb; guard text;
begin
 perform pg_advisory_xact_lock(73945194);
 select * into j from public.spry_lifecycle_jobs where id=p_id for update;
 if not found or j.kind<>'p2_sample' or j.state<>'running' or j.lease_id is distinct from p_lease or p_lease is null then return null;end if;
 perform 1 from public.spry_campaign_templates where kind='p2_sample' for share;
 guard:=public.spry_p3_experiment_guard();
 if guard='active' then
  select * into x from public.spry_p3_experiments where state='active';
  payload:=p_payload::jsonb;
  if payload->>'subject'=x.control_subject and left(payload->>'text',length(x.control_body)+2)=x.control_body||E'\n\n' and not exists(select 1 from public.spry_p3_experiment_assignments a where a.experiment_id=x.id and a.contact_id=j.contact_id) then
   -- Stable 50/50 contact assignment; no identifiers in the public URL or email copy.
   arm:=case when substr(md5(x.id::text||':'||j.contact_id::text),1,1) in ('0','1','2','3','4','5','6','7') then 'control' else 'variant' end;
   if arm='variant' then actual:=jsonb_set(payload,'{subject}',to_jsonb('Preview the 19 sections of your AI Blueprint'::text))::text;end if;
  end if;
 end if;
 if not public.spry_bind_lifecycle_payload(p_id,p_lease,actual) then return null;end if;
 if arm is not null then insert into public.spry_p3_experiment_assignments(experiment_id,job_id,contact_id,arm) values(x.id,j.id,j.contact_id,arm);end if;
 return actual;
end $$;

-- Report observed assignments and mature outcomes, not clicks or statistical significance.
create function public.spry_p3_experiment_summary() returns jsonb language sql stable security invoker set search_path='' as $$
 with latest as (select * from public.spry_p3_experiments order by started_at desc,id desc limit 1), arms as (
 select a.arm,count(*) as assigned,count(*) filter(where d.delivery_status='delivered') as delivered,
 count(*) filter(where d.delivery_status='complained') as complaints,count(*) filter(where d.delivery_status='bounced') as bounces,
 count(*) filter(where a.assigned_at<=now()-interval '7 days') as mature_assignments,
 count(*) filter(where a.assigned_at<=now()-interval '7 days' and exists(select 1 from public.spry_orders o where o.contact_id=a.contact_id and o.kind='assessment' and o.status='paid' and o.paid_at>=a.assigned_at and o.paid_at<a.assigned_at+interval '7 days' and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null)) as subsequent_live_paid
 from public.spry_p3_experiment_assignments a join latest x on x.id=a.experiment_id left join public.spry_lifecycle_delivery_receipts d on d.id=a.job_id group by a.arm)
 select jsonb_build_object('baseline',public.spry_p3_experiment_baseline(),'latest',(select jsonb_build_object('id',id,'state',state,'started_at',started_at,'stopped_at',stopped_at,'stop_reason',stop_reason,'control_subject',control_subject,'baseline',baseline) from latest),'arms',coalesce((select jsonb_agg(to_jsonb(arms) order by arm) from arms),'[]'::jsonb),'variant_subject','Preview the 19 sections of your AI Blueprint','max_assignments',200,'max_days',14,'outcome_days',7,'automatic_winner',false,'significance_claimed',false);
$$;
revoke all on function public.spry_p3_experiment_baseline(),public.spry_p3_experiment_guard(),public.spry_p3_experiment_start(uuid),public.spry_p3_experiment_stop(uuid,uuid),public.spry_p3_bind_sample_payload(uuid,uuid,text),public.spry_p3_experiment_summary() from public,anon,authenticated;
grant execute on function public.spry_p3_experiment_baseline(),public.spry_p3_experiment_guard(),public.spry_p3_experiment_start(uuid),public.spry_p3_experiment_stop(uuid,uuid),public.spry_p3_bind_sample_payload(uuid,uuid,text),public.spry_p3_experiment_summary() to service_role;
commit;
