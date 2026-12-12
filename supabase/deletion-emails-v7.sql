begin;
-- P7 deletion emails (PD65 step 4, PD66, PD72), after deletion-routine-v7.sql. Three service emails, built in code from
-- dates only (server/deletion-emails.mjs): no answer, Blueprint or business text ever reaches them. Each joins the
-- existing lifecycle sender the way files_deleted does (one job per dedupe key, Resend idempotency on the job id).
--  files_reminder_daily     one a day (Central date) from the day after delivery until the first download of the latest
--                           version or the end of its 14-day window; none while something makes the order wait (a hold,
--                           a dispute, a revision in progress), and none for orders on earlier terms.
--  intake_autosave_reminder day 7 and day 23 after the last edit of a paid intake never submitted.
--  intake_autosave_deleted  once, after spry_purge_unsubmitted deleted those answers.
-- Additive: three template rows, three views, one guarded union into public.spry_lifecycle_eligible.

insert into public.spry_campaign_templates(kind,marketing,subject,body,enabled) values
 ('files_reminder_daily',false,'Reminder: save your Blueprint files','Built by server/deletion-emails.mjs from the delivery date.',true),
 ('intake_autosave_reminder',false,'Your saved intake has not been submitted','Built by server/deletion-emails.mjs from the last-edit date.',true),
 ('intake_autosave_deleted',false,'Your unsubmitted intake answers were deleted','Built by server/deletion-emails.mjs from the deletion date.',true)
on conflict(kind) do nothing;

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
 and exists(select 1 from public.spry_orders o where o.contact_id=sc.id and o.kind='assessment' and o.status='paid');

create or replace view public.spry_intake_autosave_eligible with (security_invoker=true) as
select sc.id contact_id,x.kind,x.dedupe_key,x.due_at
from public.spry_assessments a
join public.spry_contacts sc on sc.client_id=a.client_id
cross join public.spry_launch_settings s
left join public.spry_marketing_preferences mp on mp.contact_id=sc.id
cross join lateral (
 select 'intake_autosave_reminder'::text kind,sc.id::text||':intake_autosave_reminder:'||a.client_id::text||':'||extract(epoch from a.updated_at)::bigint::text||':'||d::text dedupe_key,
  a.updated_at+make_interval(days=>d) due_at
 from unnest(array[7,23]) d
 where a.status='intake' and a.answers<>'{}'::jsonb and a.autosave_deleted_at is null
  -- one reminder at a time: the day-7 one only until day 23, the day-23 one only until the deletion
  and a.updated_at<=now()-make_interval(days=>d) and a.updated_at>now()-make_interval(days=>case d when 7 then 23 else 30 end)
 union all
 select 'intake_autosave_deleted',sc.id::text||':intake_autosave_deleted:'||a.client_id::text||':'||extract(epoch from a.autosave_deleted_at)::bigint::text,a.autosave_deleted_at
 where a.autosave_deleted_at is not null and a.answers='{}'::jsonb
) x
join public.spry_campaign_templates t on t.kind=x.kind and t.enabled and not t.marketing
where s.id and x.due_at>=s.started_at and x.due_at<=now()
 and not sc.service_email_opt_out and mp.suppressed_at is null
 and exists(select 1 from public.spry_orders o where o.contact_id=sc.id and o.kind='assessment' and o.status='paid');

-- The reminder view asks the same question both deletion paths ask (what makes this order wait); a reason, no content.
grant execute on function spry_private.file_deletion_blocked(uuid) to service_role;
revoke all on public.spry_files_reminder_eligible,public.spry_intake_autosave_eligible from public,anon,authenticated;
grant select on public.spry_files_reminder_eligible,public.spry_intake_autosave_eligible to service_role;
do $$ declare prior text; begin
 prior:=regexp_replace(pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,true),';[[:space:]]*$','');
 if prior is null then raise exception 'Existing lifecycle eligibility view required'; end if;
 if position('spry_files_reminder_eligible' in prior)=0 then
  execute 'create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as select e.* from ('||prior||') e union all select * from public.spry_files_reminder_eligible union all select * from public.spry_intake_autosave_eligible';
 end if;
end $$;

insert into public.spry_schema_version(migration) values('deletion-emails-v7') on conflict do nothing;
commit;
