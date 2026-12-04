-- Disposable database only. All synthetic assignments/delivery evidence rolled back.
begin;
do $$ declare owner_id uuid:=gen_random_uuid(); contact uuid:=gen_random_uuid(); job uuid:=gen_random_uuid(); lease uuid:=gen_random_uuid(); exp uuid; r jsonb; actual text; payload text; t public.spry_campaign_templates%rowtype; begin
 if has_function_privilege('anon','public.spry_p3_experiment_summary()','EXECUTE') or has_function_privilege('authenticated','public.spry_p3_bind_sample_payload(uuid,uuid,text)','EXECUTE') or has_table_privilege('authenticated','public.spry_p3_experiment_assignments','SELECT') then raise exception 'experiment data exposed';end if;
 if exists(select 1 from public.spry_p3_experiments) then raise exception 'clean fixture required';end if;
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values(owner_id,'authenticated','authenticated',owner_id::text||'@example.invalid',now(),now(),now());
 insert into public.spry_founders(user_id) values(owner_id);
 insert into public.spry_blueprint_owners(user_id) values(owner_id);
 update public.spry_automation_settings set paused=false,email_enabled=true where id;
 update public.spry_launch_settings set campaigns_enabled=true,started_at=now()-interval '6 days' where id;
 update public.spry_commercial_settings set marketing_enabled=true,mailing_address='Synthetic test address' where id;
 update public.spry_campaign_templates set enabled=true where kind='p2_sample' returning * into t;
 r:=public.spry_p3_experiment_start(owner_id);if r->>'started'<>'false' or r->>'reason'<>'insufficient_baseline' then raise exception 'insufficient baseline did not block start';end if;
 -- Direct synthetic active row exercises binding and rollback; no fake baseline in runtime or production.
 insert into public.spry_p3_experiments(actor,control_subject,control_body,baseline) values(owner_id,t.subject,t.body,'{"fixture":true}') returning id into exp;
 insert into public.spry_contacts(id,email,name,stage,source) values(contact,contact::text||'@example.invalid','Experiment fixture','profile_completed','fixture');
 insert into public.spry_contact_events(id,contact_id,kind,payload,created_at) values(gen_random_uuid(),contact,'profile','{"marketing":true,"sample_engagement":{"kind":"requested_preview_followup","case":"overview"}}',now()-interval '5 days');
 insert into public.spry_marketing_preferences(contact_id,consent_at,confirmed_at,unsubscribe_token) values(contact,now()-interval '5 days',now()-interval '5 days',gen_random_uuid());
 insert into public.spry_lifecycle_jobs(id,contact_id,kind,dedupe_key,due_at,state,attempts,lease_id,lease_until) values(job,contact,'p2_sample',contact::text||':p2_sample:once',now()-interval '1 day','running',1,lease,now()+interval '5 minutes');
 payload:=jsonb_build_object('subject',t.subject,'text',t.body||E'\n\nhttps://wekeepyouspry.com/sample-blueprint','to',jsonb_build_array(contact::text||'@example.invalid'))::text;
 actual:=public.spry_p3_bind_sample_payload(job,lease,payload);
 if actual is null or (actual::jsonb-'subject') is distinct from (payload::jsonb-'subject') or not exists(select 1 from public.spry_p3_experiment_assignments where job_id=job and experiment_id=exp) then raise exception 'experiment binding failed';end if;
 if public.spry_p3_bind_sample_payload(job,lease,payload) is not null then raise exception 'duplicate bind allowed';end if;
 update public.spry_lifecycle_jobs set provider_id='p3-fixture-'||job::text,state='done' where id=job;
 insert into public.spry_email_events(event_id,provider_id,event_type) values('p3-fixture-complaint-'||job::text,'p3-fixture-'||job::text,'email.complained');
 if public.spry_p3_experiment_guard()<>'complaint' or public.spry_p3_experiment_guard()<>'idle' then raise exception 'automatic complaint rollback failed';end if;
 insert into public.spry_p3_experiments(actor,control_subject,control_body,baseline) values(owner_id,t.subject,t.body,'{"fixture":true}') returning id into exp;
 if not public.spry_p3_experiment_stop(owner_id,exp) or public.spry_p3_experiment_guard()<>'idle' then raise exception 'owner rollback failed';end if;
 if (select subject from public.spry_campaign_templates where kind='p2_sample')<>t.subject then raise exception 'canonical template mutated';end if;
end $$;
rollback;
