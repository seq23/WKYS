-- Allow the assessment-mode notification lane to claim paid-order, inquiry,
-- intake, draft-status, payment-exception, and support-request founder alerts
-- in addition to operational exception notices (configured recipients stay in
-- spry_wl_notify_settings; no PII is included in notice emails).
create or replace function public.spry_claim_assessment_notice()
returns setof public.spry_wl_notifications
language plpgsql security invoker set search_path='' as $$
begin
 update public.spry_wl_notifications
 set state='failed'
 where category in (
  'assessment_paid','implementation_paid','inquiry','intake_submitted',
  'assessment_ready','assessment_failed','payment_exception','support_request',
  'assessment_exception','service_delivery_exception','p3_operational_escalation'
 )
 and state='running' and next_at<=now() and attempts>=5;

 if not exists(select 1 from public.spry_wl_notify_settings where id and enabled and cardinality(recipients)>0) then
  return;
 end if;

 return query
 update public.spry_wl_notifications n
 set state='running', attempts=n.attempts+1, lease=gen_random_uuid(), next_at=now()+interval '10 minutes'
 where n.id=(
  select q.id from public.spry_wl_notifications q
  where q.category in (
   'assessment_paid','implementation_paid','inquiry','intake_submitted',
   'assessment_ready','assessment_failed','payment_exception','support_request',
   'assessment_exception','service_delivery_exception','p3_operational_escalation'
  )
  and q.state in ('queued','running') and q.next_at<=now() and q.attempts<5
  order by q.created_at
  for update skip locked
  limit 1
 )
 returning n.*;
end $$;
