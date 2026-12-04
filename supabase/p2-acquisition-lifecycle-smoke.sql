-- Rollback-only. Run after all additive migrations on an isolated database.
begin;
do $$ declare cid uuid:=gen_random_uuid(); eid uuid:=gen_random_uuid(); jid uuid; lease uuid; tok uuid:=gen_random_uuid(); begin
 if exists(select 1 from public.spry_campaign_templates where kind like 'p2_%' and enabled) then raise exception 'P2 templates must install disabled';end if;
 if exists(select 1 from public.spry_campaign_templates where kind='consultation' and enabled) then raise exception 'consultation promotion enabled';end if;
 insert into public.spry_contacts(id,email,name,stage,source) values(cid,'p2-lifecycle-'||cid::text||'@example.invalid','P2 synthetic','profile_completed','fixture');
 insert into public.spry_contact_events(id,contact_id,kind,payload,created_at) values(eid,cid,'profile','{"marketing":true,"diagnostic":{"tool":"ai-roi-calculator","segment":"roi"},"attribution":{"landing":"/sample-blueprint"}}',now()-interval '5 days');
 update public.spry_launch_settings set started_at=now()-interval '6 days' where id;
 update public.spry_campaign_templates set enabled=true where kind in ('p2_diagnostic','p2_sample');
 insert into public.spry_marketing_preferences(contact_id,consent_at,unsubscribe_token) values(cid,now()-interval '5 days',tok) on conflict(contact_id) do update set consent_at=excluded.consent_at,unsubscribe_token=excluded.unsubscribe_token;
 if exists(select 1 from public.spry_p2_acquisition_eligible where contact_id=cid) then raise exception 'unconfirmed consent enrolled';end if;
 update public.spry_marketing_preferences set confirmed_at=now()-interval '5 days' where contact_id=cid;
 if (select count(*) from public.spry_p2_acquisition_eligible where contact_id=cid)<>1 or exists(select 1 from public.spry_p2_acquisition_eligible where contact_id=cid and kind='p2_sample') then raise exception 'landing hint incorrectly qualifies sample';end if;
 insert into public.spry_contact_events(id,contact_id,kind,payload,created_at) values(gen_random_uuid(),cid,'profile','{"marketing":true,"sample_engagement":{"kind":"requested_preview_followup","case":"overview"},"acquisition_context":{"scope":"department","buyer":"functional"}}',now()-interval '5 days');
 if (select count(*) from public.spry_p2_acquisition_eligible where contact_id=cid)<>2 then raise exception 'confirmed diagnostic/sample not eligible';end if;
 insert into public.spry_lifecycle_jobs(contact_id,kind,dedupe_key,due_at,state,attempts,updated_at) select contact_id,kind,dedupe_key,due_at,'done',1,now()-interval '1 day' from public.spry_p2_acquisition_eligible where contact_id=cid and kind='p2_diagnostic' returning id into jid;
 if public.spry_promo_capacity(cid) then raise exception '72-hour cap failed';end if;
 update public.spry_lifecycle_jobs set updated_at=now()-interval '4 days' where id=jid;
 if not public.spry_promo_capacity(cid) then raise exception 'cap did not reopen';end if;
 insert into public.spry_marketing_jobs(contact_id,step,due_at,state,updated_at) values(cid,0,now()-interval '8 days','done',now()-interval '8 days'),(cid,1,now()-interval '12 days','done',now()-interval '12 days') on conflict(contact_id,step) do update set state='done',updated_at=excluded.updated_at;
 if public.spry_promo_capacity(cid) then raise exception '14-day cap failed';end if;
 update public.spry_marketing_preferences set unsubscribed_at=now() where contact_id=cid;
 if exists(select 1 from public.spry_p2_acquisition_eligible where contact_id=cid) then raise exception 'unsubscribe after enqueue not suppressed';end if;
 update public.spry_marketing_preferences set unsubscribed_at=null where contact_id=cid;
 insert into public.spry_orders(contact_id,kind,amount,status,stripe_session,paid_at) values(cid,'assessment',150000,'paid','cs_live_p2fixture'||replace(cid::text,'-',''),now());
 if exists(select 1 from public.spry_p2_acquisition_eligible where contact_id=cid) then raise exception 'purchase did not suppress promotion';end if;
 if has_function_privilege('anon','public.spry_p2_retry_preflight(uuid,uuid)','EXECUTE') or has_table_privilege('authenticated','public.spry_p2_acquisition_eligible','SELECT') then raise exception 'private lifecycle access leaked';end if;
end $$;
rollback;
