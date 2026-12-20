-- WKYS: the founder is told, never blocked (her words 20 Dec 2026: "i dont want cost to block a blueprint (i feel like id be
-- okay with a blueprint costing up to $250 but i would like to not cap it....i guess if my margins become less than 50% its
-- worrying"; founder walk 31: a Blueprint published whose email is not queued). Four alert kinds, each one row in
-- spry_wl_notifications (category blueprint_urgent, the same sender path as the stall alerts), each once:
--   not-queued  a Blueprint published more than 10 minutes ago whose "ready" email has no job, a failed or skipped job, or a
--               job still queued 10 minutes past due. The details name the cause (invite needs_review, opt-out, job state).
--   cost-over   one client's real AI spend passed $250 (received cost where reported, else the reserved amount).
--   margin-low  that spend is over half of what the client paid (a paid order only; a comped test order has no revenue).
--   calls-over  one draft passed 30 AI calls (the hold was removed by blueprint-no-call-cap.sql; the job keeps going).
-- New functions only; the older urgent functions are not edited. Only clients active in the last 3 days are looked at, so the
-- first run never floods the founder with history. No table, row or grant on existing data changes.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
create or replace function public.spry_enqueue_blueprint_watch() returns integer language plpgsql security invoker set search_path='' as $$
declare n integer:=0;k integer;cost_over constant bigint:=250000000;calls_at constant integer:=30;begin
 -- 31. published, but the email is not on its way
 insert into public.spry_wl_notifications(event_key,category,target)
 select 'blueprint-urgent:not-queued:'||cur.client_id::text||':'||r.revision::text,'blueprint_urgent',cur.client_id
 from public.spry_blueprint_current cur
 join public.spry_blueprint_revisions r on (r.client_id,r.revision)=(cur.client_id,cur.revision)
 join public.spry_assessment_publications pub on pub.client_id=cur.client_id
 join public.spry_contacts c on c.client_id=cur.client_id
 left join public.spry_lifecycle_jobs j on j.dedupe_key=c.id::text||':blueprint_ready:'||case when r.revision=1 then 'once' else 'revision-'||r.revision::text end
 where r.state='published' and pub.report_sha256=r.report_sha256
  and pub.published_at<now()-interval '10 minutes' and pub.published_at>now()-interval '14 days'
  and pub.published_at>=(select installed_at from public.spry_blueprint_notice_config where id)
  and (j.id is null
   or (j.state in ('failed','skipped') and coalesce(j.error_code,'') not in ('ALREADY_DOWNLOADED'))
   or (j.state='queued' and j.due_at<now()-interval '10 minutes'))
 on conflict(event_key) do nothing;
 get diagnostics k=row_count;n:=n+k;
 -- 32. spend passed $250, and spend over half of what was paid
 with spend as (select r.client_id,sum(case when r.receipt_state='received' and r.reported_microusd is not null then r.reported_microusd else r.reserved_microusd end) total
  from public.spry_ai_reservations r
  where r.client_id in (select x.client_id from public.spry_ai_reservations x where x.client_id is not null and x.created_at>now()-interval '3 days')
  group by r.client_id)
 insert into public.spry_wl_notifications(event_key,category,target)
 select 'blueprint-urgent:cost-over:'||s.client_id::text,'blueprint_urgent',s.client_id from spend s where s.total>cost_over
 on conflict(event_key) do nothing;
 get diagnostics k=row_count;n:=n+k;
 with spend as (select r.client_id,sum(case when r.receipt_state='received' and r.reported_microusd is not null then r.reported_microusd else r.reserved_microusd end) total
  from public.spry_ai_reservations r
  where r.client_id in (select x.client_id from public.spry_ai_reservations x where x.client_id is not null and x.created_at>now()-interval '3 days')
  group by r.client_id),
 paid as (select c.client_id,sum(o.amount) cents from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id where o.kind='assessment' and o.status='paid' group by c.client_id)
 insert into public.spry_wl_notifications(event_key,category,target)
 select 'blueprint-urgent:margin-low:'||s.client_id::text,'blueprint_urgent',s.client_id from spend s join paid p on p.client_id=s.client_id
 where s.total/10000.0*2>p.cents
 on conflict(event_key) do nothing;
 get diagnostics k=row_count;n:=n+k;
 -- 36. a draft past 30 AI calls keeps going; the founder is told once per job
 insert into public.spry_wl_notifications(event_key,category,target)
 select 'blueprint-urgent:calls-over:'||j.id::text,'blueprint_urgent',j.id from public.spry_automation_jobs j
 where j.kind='assessment_draft' and j.dedupe_key like 'draft-v2:%' and j.ai_calls>=calls_at and j.updated_at>now()-interval '3 days'
 on conflict(event_key) do nothing;
 get diagnostics k=row_count;n:=n+k;
 return n;
end $$;
create or replace function public.spry_blueprint_watch_details(p_id uuid,p_lease uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare n public.spry_wl_notifications%rowtype;j public.spry_automation_jobs%rowtype;ct public.spry_contacts%rowtype;lj public.spry_lifecycle_jobs%rowtype;
 o public.spry_orders%rowtype;cid uuid;kind text;rev integer;spend bigint;paid bigint;cause text;pub timestamptz;begin
 select * into n from public.spry_wl_notifications where id=p_id and category='blueprint_urgent' and state='running' and lease=p_lease;
 if not found then return null;end if;
 kind:=split_part(n.event_key,':',2);
 if kind not in ('not-queued','cost-over','margin-low','calls-over') then return null;end if;
 if kind='calls-over' then
  select * into j from public.spry_automation_jobs where id=n.target;
  select client_id into cid from public.spry_contacts where id=j.contact_id;
 else cid:=n.target;end if;
 select * into ct from public.spry_contacts where client_id=cid;
 select o2.* into o from public.spry_orders o2 join public.spry_contacts c on c.id=o2.contact_id where c.client_id=cid and o2.kind='assessment' and o2.status in ('paid','comped') order by o2.paid_at desc nulls last limit 1;
 select coalesce(sum(case when receipt_state='received' and reported_microusd is not null then reported_microusd else reserved_microusd end),0) into spend from public.spry_ai_reservations where client_id=cid;
 select coalesce(sum(o3.amount),0) into paid from public.spry_orders o3 join public.spry_contacts c on c.id=o3.contact_id where c.client_id=cid and o3.kind='assessment' and o3.status='paid';
 if kind='not-queued' then
  rev:=nullif(split_part(n.event_key,':',4),'')::integer;
  select * into lj from public.spry_lifecycle_jobs where dedupe_key=ct.id::text||':blueprint_ready:'||case when rev=1 then 'once' else 'revision-'||rev::text end;
  select published_at into pub from public.spry_assessment_publications where client_id=cid;
  cause:=case when ct.id is null then 'no_contact'
   when ct.invite_status is distinct from 'sent' then 'invite_'||coalesce(ct.invite_status,'unknown')
   when ct.service_email_opt_out then 'email_opt_out'
   when ct.stage='closed' then 'contact_closed'
   when lj.id is null then 'no_email_job'
   when lj.state in ('failed','skipped') then 'job_'||lj.state||case when coalesce(lj.error_code,'')<>'' then ':'||lj.error_code else '' end
   else 'job_waiting' end;
 end if;
 return jsonb_build_object('event',kind,'event_key',n.event_key,'client_id',cid,'order_id',o.id,'paid_at',o.paid_at,'order_status',o.status,
  'revision',rev,'published_at',pub,'cause',cause,'spend_microusd',spend,'paid_cents',paid,
  'job_id',j.id,'job_state',j.state,'attempts',j.attempts,'ai_calls',j.ai_calls);
end $$;
revoke all on function public.spry_enqueue_blueprint_watch(),public.spry_blueprint_watch_details(uuid,uuid) from public,anon,authenticated;
grant execute on function public.spry_enqueue_blueprint_watch(),public.spry_blueprint_watch_details(uuid,uuid) to service_role;
insert into public.spry_schema_version(migration) values('blueprint-watch-alerts') on conflict do nothing;
commit;
