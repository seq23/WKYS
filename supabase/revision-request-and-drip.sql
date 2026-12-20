begin;
-- WKYS (her words 20 Dec 2026): a client tells the founder what is wrong inside the 7-day free-revision window, the
-- founder is emailed at once, and the days between delivery and deletion get their own service emails.
--  1. spry_submit_revision_request: the ONE write path for the "Something wrong in your Blueprint?" box. It re-reads the
--     window itself (the client's own clock and the page are never trusted), caps requests per client, stores a
--     spry_portal_requests row (subject "Free revision request") and queues one founder alert
--     (spry_wl_notifications, category blueprint_urgent, key blueprint-urgent:revision-request:<request id>).
--  2. spry_revision_request_details: what the founder alert email prints (server/blueprint-urgent.mjs).
--  3. spry_founder_revision_requests: what the founder cockpit lists for one client.
--  4. Five service emails (day 3, day 8, then 3 days left, 2 days left, last day), generic, dates and links only
--     (server/deletion-emails.mjs), and spry_delivery_drip_eligible. One email a day: files_reminder_daily is skipped
--     on a day one of these (or the day-5 momentum check) goes. Same guards as files_reminder_daily: nothing after the
--     files are deleted, none while a hold, a dispute or a revision in progress makes the order wait, none for orders
--     on earlier terms. A revised delivery restarts the dates (the dedupe key carries the delivery time).
-- Additive: new functions, template rows and one view; spry_files_reminder_eligible is re-created with one extra
-- condition and the guarded union into spry_lifecycle_eligible is added once. Re-runnable.
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());

create or replace function public.spry_submit_revision_request(p_client uuid,p_user uuid,p_part text,p_wrong text,p_instead text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w jsonb;part text:=btrim(coalesce(p_part,''));wrong text:=btrim(coalesce(p_wrong,''));instead text:=btrim(coalesce(p_instead,''));rid uuid;
begin
 if p_client is null or p_user is null or not exists(select 1 from public.spry_memberships m where m.client_id=p_client and m.user_id=p_user) then return jsonb_build_object('ok',false,'reason','forbidden');end if;
 if part ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]' or wrong ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]' or instead ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]'
  or char_length(part) not between 1 and 80 or char_length(wrong) not between 10 and 2000 or char_length(instead)>700 then return jsonb_build_object('ok',false,'reason','invalid');end if;
 -- Lock this client's requests so two presses cannot slip past the cap or the window together.
 perform pg_advisory_xact_lock(hashtextextended('revision-request:'||p_client::text,0));
 w:=public.spry_order_windows(p_client);
 if w is null or coalesce((w->>'applies')::boolean,false) is not true then return jsonb_build_object('ok',false,'reason','closed');end if;
 if coalesce((w->>'revision_used')::boolean,false) then return jsonb_build_object('ok',false,'reason','used');end if;
 if (w->>'revision_until')::timestamptz<=now() then return jsonb_build_object('ok',false,'reason','closed');end if;
 if (select count(*) from public.spry_portal_requests r where r.client_id=p_client and r.subject='Free revision request')>=5 then return jsonb_build_object('ok',false,'reason','too_many');end if;
 insert into public.spry_portal_requests(client_id,user_id,subject,message)
 values(p_client,p_user,'Free revision request','Part of the Blueprint: '||part||E'\nWhat is wrong: '||wrong||E'\nWhat it should say or do instead: '||case when instead='' then '(not given)' else instead end)
 returning id into rid;
 insert into public.spry_wl_notifications(event_key,category,target) values('blueprint-urgent:revision-request:'||rid::text,'blueprint_urgent',rid) on conflict(event_key) do nothing;
 return jsonb_build_object('ok',true,'id',rid,'revision_until',w->>'revision_until');
end $$;

create or replace function public.spry_revision_request_details(p_id uuid,p_lease uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare n public.spry_wl_notifications%rowtype;r public.spry_portal_requests%rowtype;o public.spry_orders%rowtype;w jsonb;
begin
 select * into n from public.spry_wl_notifications where id=p_id and category='blueprint_urgent' and state='running' and lease=p_lease and event_key like 'blueprint-urgent:revision-request:%';
 if not found then return null;end if;
 select * into r from public.spry_portal_requests where id=n.target;
 if not found then return null;end if;
 select o2.* into o from public.spry_orders o2 join public.spry_contacts c on c.id=o2.contact_id where c.client_id=r.client_id and o2.kind='assessment' and o2.status in ('paid','comped') order by o2.paid_at desc nulls last limit 1;
 w:=public.spry_order_windows(r.client_id);
 return jsonb_build_object('event','revision-request','event_key',n.event_key,'client_id',r.client_id,'order_id',o.id,'request_id',r.id,'message',r.message,'requested_at',r.created_at,
  'revision_until',w->>'revision_until','revision_used',w->'revision_used');
end $$;

create or replace function public.spry_founder_revision_requests(p_client uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare w jsonb;
begin
 if p_client is null then return null;end if;
 select public.spry_order_windows(p_client) into w;
 return jsonb_build_object('revision_until',w->>'revision_until','revision_used',coalesce((w->>'revision_used')::boolean,false),'delivered_at',w->>'delivered_at',
  'requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'created_at',r.created_at,'message',r.message,'status',r.status,
    'inside_window',case when w->>'revision_until' is null then null else r.created_at<=(w->>'revision_until')::timestamptz end) order by r.created_at desc)
   from (select * from public.spry_portal_requests x where x.client_id=p_client and x.subject='Free revision request' order by x.created_at desc limit 20) r),'[]'::jsonb));
end $$;
revoke all on function public.spry_submit_revision_request(uuid,uuid,text,text,text),public.spry_revision_request_details(uuid,uuid),public.spry_founder_revision_requests(uuid) from public,anon,authenticated;
grant execute on function public.spry_submit_revision_request(uuid,uuid,text,text,text),public.spry_revision_request_details(uuid,uuid),public.spry_founder_revision_requests(uuid) to service_role;

-- The five scheduled dates of one delivery, in Central days: day 3 and day 8 after delivery, then 3 days, 2 days and 1 day
-- before the files are deleted (delivery + 14 days). "Last day" is the day before the deletion day, so a full day remains.
create or replace function public.spry_delivery_drip_dates(p_published timestamptz) returns table(kind text,on_date date)
language sql stable set search_path='' as $$
 select * from (values
  ('delivery_drip_day3',(timezone('America/Chicago',p_published))::date+3),
  ('delivery_drip_day8',(timezone('America/Chicago',p_published))::date+8),
  ('delivery_drip_days_left_3',(timezone('America/Chicago',p_published+interval '14 days'))::date-3),
  ('delivery_drip_days_left_2',(timezone('America/Chicago',p_published+interval '14 days'))::date-2),
  ('delivery_drip_last_day',(timezone('America/Chicago',p_published+interval '14 days'))::date-1)) v(kind,on_date)
$$;
revoke all on function public.spry_delivery_drip_dates(timestamptz) from public,anon,authenticated;
grant execute on function public.spry_delivery_drip_dates(timestamptz) to service_role;

insert into public.spry_campaign_templates(kind,marketing,subject,body,enabled) values
 ('delivery_drip_day3',false,'Your Blueprint: have you opened your files?','Built by server/deletion-emails.mjs from the delivery date.',true),
 ('delivery_drip_day8',false,'Your Blueprint files: about a week left','Built by server/deletion-emails.mjs from the delivery date.',true),
 ('delivery_drip_days_left_3',false,'3 days left to save your Blueprint files','Built by server/deletion-emails.mjs from the delivery date.',true),
 ('delivery_drip_days_left_2',false,'2 days left to save your Blueprint files','Built by server/deletion-emails.mjs from the delivery date.',true),
 ('delivery_drip_last_day',false,'Last day to save your Blueprint files','Built by server/deletion-emails.mjs from the delivery date.',true)
on conflict(kind) do nothing;

create or replace view public.spry_delivery_drip_eligible with (security_invoker=true) as
select sc.id contact_id,d.kind,
 sc.id::text||':'||d.kind||':'||p.client_id::text||':'||extract(epoch from p.published_at)::bigint::text dedupe_key,
 timezone('America/Chicago',date_trunc('day',timezone('America/Chicago',now()))) due_at
from public.spry_assessment_publications p
join public.spry_contacts sc on sc.client_id=p.client_id
cross join public.spry_launch_settings s
cross join public.spry_retention_policy rp
cross join lateral public.spry_delivery_drip_dates(p.published_at) d
join public.spry_campaign_templates t on t.kind=d.kind and t.enabled and not t.marketing
left join public.spry_marketing_preferences mp on mp.contact_id=sc.id
where s.id and rp.id and p.files_deleted_at is null
 and d.on_date=(timezone('America/Chicago',now()))::date
 and p.published_at>now()-interval '14 days' and p.published_at>=s.started_at
 and coalesce((select min(h.published_at) from public.spry_blueprint_publication_history h where h.client_id=p.client_id),p.published_at)>=rp.files_cutover_at
 and spry_private.file_deletion_blocked(p.client_id) is null
 and not sc.service_email_opt_out and mp.suppressed_at is null
 and exists(select 1 from public.spry_orders o where o.contact_id=sc.id and o.kind='assessment' and o.status='paid');

-- files_reminder_daily: the same view as deletion-emails-v7.sql with one more condition. On a day a scheduled email goes
-- (above) or the day-5 momentum check is due, the reminder is skipped, so the buyer gets one WKYS email that day.
create or replace view public.spry_files_reminder_eligible with (security_invoker=true) as
select sc.id contact_id,'files_reminder_daily'::text kind,
 sc.id::text||':files_reminder_daily:'||p.client_id::text||':'||to_char(timezone('America/Chicago',now()),'YYYY-MM-DD') dedupe_key,
 timezone('America/Chicago',date_trunc('day',timezone('America/Chicago',now()))) due_at
from public.spry_assessment_publications p
join public.spry_contacts sc on sc.client_id=p.client_id
join public.spry_campaign_templates t on t.kind='files_reminder_daily' and t.enabled and not t.marketing
cross join public.spry_launch_settings s
cross join public.spry_retention_policy rp
left join public.spry_marketing_preferences mp on mp.contact_id=sc.id
where s.id and rp.id and p.files_deleted_at is null
 and date_trunc('day',timezone('America/Chicago',p.published_at))<date_trunc('day',timezone('America/Chicago',now()))
 and p.published_at>now()-interval '14 days' and p.published_at>=s.started_at
 and coalesce((select min(h.published_at) from public.spry_blueprint_publication_history h where h.client_id=p.client_id),p.published_at)>=rp.files_cutover_at
 and spry_private.file_deletion_blocked(p.client_id) is null
 and not exists(select 1 from public.spry_download_receipts dr where dr.client_id=p.client_id and dr.latest_at>=p.published_at)
 and not sc.service_email_opt_out and mp.suppressed_at is null
 and exists(select 1 from public.spry_orders o where o.contact_id=sc.id and o.kind='assessment' and o.status='paid')
 and not exists(select 1 from public.spry_delivery_drip_dates(p.published_at) dd where dd.on_date=(timezone('America/Chicago',now()))::date)
 and (timezone('America/Chicago',p.published_at+interval '5 days'))::date<>(timezone('America/Chicago',now()))::date;

revoke all on public.spry_delivery_drip_eligible,public.spry_files_reminder_eligible from public,anon,authenticated;
grant select on public.spry_delivery_drip_eligible,public.spry_files_reminder_eligible to service_role;
do $$ declare prior text; begin
 prior:=regexp_replace(pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,true),';[[:space:]]*$','');
 if prior is null then raise exception 'Existing lifecycle eligibility view required'; end if;
 if position('spry_delivery_drip_eligible' in prior)=0 then
  execute 'create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as select e.* from ('||prior||') e union all select * from public.spry_delivery_drip_eligible';
 end if;
end $$;

insert into public.spry_schema_version(migration) values('revision-request-and-drip') on conflict do nothing;
commit;
