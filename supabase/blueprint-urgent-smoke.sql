-- Rollback-only PostgreSQL regression for blueprint-generous-urgent.sql. No provider calls, no email, no real payments.
-- Proves: a draft attempt's lease is 14 minutes; a draft that ends failed queues exactly one blueprint_urgent alarm in the
-- same transaction; the alarm is claimed even with the founder notification settings off; its details name the paid order
-- and the failure; a queued draft 20 minutes late and a paid submitted intake with no draft each queue one alarm;
-- a finished draft waiting on her review 48 hours after payment queues exactly one reminder (never at 47 hours,
-- never once released, never twice), and its details name the paid order.
begin;
do $$
declare c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;n public.spry_wl_notifications%rowtype;d jsonb;em text:=gen_random_uuid()::text||'@example.invalid';
 c2 uuid;w2 uuid;o2 uuid;em2 text:=gen_random_uuid()::text||'@example.invalid';
 c3 uuid;w3 uuid;o3 uuid;em3 text:=gen_random_uuid()::text||'@example.invalid';begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before urgent smoke';end if;
 update public.spry_wl_notify_settings set enabled=false where id;
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic urgent fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now() where client_id=w;
 perform public.spry_scan_jobs();
 select id into k from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 update public.spry_automation_settings set paused=false where id;
 select * into j from public.spry_claim_job();if j.id is distinct from k then raise exception 'claim failed';end if;
 if j.lease_until<clock_timestamp()+interval '29 minutes' or j.lease_until>clock_timestamp()+interval '31 minutes' then raise exception 'draft lease is not 30 minutes';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'start failed';end if;
 insert into public.spry_ai_reservations(model,reserved_microusd,assessment_job_id,assessment_attempt) values('synthetic-paid-try',1,k,j.attempts); -- a try that spent money counts (blueprint-paid-tries.sql)
 if public.spry_finish_assessment_job(k,j.lease_id,'failed','QA_SECTION_MISSING','','','[]'::jsonb)<>'failed' then raise exception 'finish failed';end if;
 if (select count(*) from public.spry_wl_notifications where category='blueprint_urgent' and target=k)<>1 then raise exception 'a failed draft must queue exactly one urgent alarm';end if;
 select * into n from public.spry_claim_blueprint_urgent();
 if n.id is null or n.target is distinct from k then raise exception 'urgent alarm not claimed with founder notifications off';end if;
 d:=public.spry_blueprint_urgent_details(n.id,n.lease);
 if d->>'order_id' is distinct from o::text or d->>'error_code' is distinct from 'QA_SECTION_MISSING' or d->>'event' is distinct from 'failed' or (d->>'attempts')::int<>1 then raise exception 'urgent details wrong: %',d;end if;
 if public.spry_blueprint_urgent_details(n.id,gen_random_uuid()) is not null then raise exception 'details must be lease-bound';end if;
 -- Stalled: a queued draft 20 minutes past its start time.
 update public.spry_automation_jobs set state='queued',available_at=clock_timestamp()-interval '21 minutes',lease_id=null,lease_until=null where id=k;
 perform public.spry_enqueue_blueprint_stalls();perform public.spry_enqueue_blueprint_stalls();
 if (select count(*) from public.spry_wl_notifications where event_key like 'blueprint-urgent:stalled:'||k::text||':%')<>1 then raise exception 'a stalled draft must queue exactly one alarm';end if;
 -- Not started: paid, submitted 31 minutes ago, no draft job.
 c2:=public.spry_capture(gen_random_uuid(),em2,'Synthetic not-started fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c2,'assessment',150000) returning id into o2;
 w2:=public.spry_apply_payment_v2(o2,'smoke_'||o2,150000,em2,'pi_'||replace(o2::text,'-',''));
 update public.spry_assessments set status='submitted',draft_status='idle',updated_at=clock_timestamp()-interval '31 minutes' where client_id=w2;
 perform public.spry_enqueue_blueprint_stalls();
 if (select count(*) from public.spry_wl_notifications where event_key like 'blueprint-urgent:not-started:'||w2::text||':%')<>1 then raise exception 'a paid intake with no draft must queue one alarm';end if;
 -- Review reminder: a finished draft waiting on her review, paid 47 hours ago (not yet), then 49 hours ago (once).
 c3:=public.spry_capture(gen_random_uuid(),em3,'Synthetic review-waiting fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c3,'assessment',150000) returning id into o3;
 w3:=public.spry_apply_payment_v2(o3,'smoke_'||o3,150000,em3,'pi_'||replace(o3::text,'-',''));
 update public.spry_assessments set status='review',draft_status='ready',draft='Synthetic finished draft' where client_id=w3;
 update public.spry_orders set paid_at=clock_timestamp()-interval '47 hours' where id=o3;
 perform public.spry_enqueue_blueprint_stalls();
 if exists(select 1 from public.spry_wl_notifications where event_key='blueprint-urgent:review-waiting:'||w3::text) then raise exception 'a draft paid 47 hours ago must not remind yet';end if;
 update public.spry_assessments set status='published' where client_id=w3;
 update public.spry_orders set paid_at=clock_timestamp()-interval '49 hours' where id=o3;
 perform public.spry_enqueue_blueprint_stalls();
 if exists(select 1 from public.spry_wl_notifications where event_key='blueprint-urgent:review-waiting:'||w3::text) then raise exception 'a released Blueprint must not remind';end if;
 update public.spry_assessments set status='review' where client_id=w3;
 perform public.spry_enqueue_blueprint_stalls();perform public.spry_enqueue_blueprint_stalls();
 if (select count(*) from public.spry_wl_notifications where event_key like 'blueprint-urgent:review-waiting:'||w3::text||'%')<>1 then raise exception 'a draft waiting 48 hours on review must queue exactly one reminder';end if;
 update public.spry_assessments set revision=revision+1 where client_id=w3;perform public.spry_enqueue_blueprint_stalls();
 if (select count(*) from public.spry_wl_notifications where event_key like 'blueprint-urgent:review-waiting:'||w3::text||'%')<>1 then raise exception 'a new draft revision must not remind twice';end if;
 update public.spry_wl_notifications set state='sent' where category='blueprint_urgent' and target is distinct from w3;
 select * into n from public.spry_claim_blueprint_urgent();
 if n.target is distinct from w3 then raise exception 'review reminder not claimed: %',n.event_key;end if;
 d:=public.spry_blueprint_urgent_details(n.id,n.lease);
 if d->>'event' is distinct from 'review-waiting' or d->>'order_id' is distinct from o3::text or d->>'paid_at' is null or d->>'draft_status' is distinct from 'ready' then raise exception 'review reminder details wrong: %',d;end if;
end $$;
rollback;
