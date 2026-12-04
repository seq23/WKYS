-- Rollback-only; disposable database after p2-acquisition-engagement.sql.
begin;
do $$ declare cid uuid:=gen_random_uuid(); tok uuid:=gen_random_uuid(); r jsonb; begin
 if exists(select 1 from public.spry_campaign_templates where kind like 'p2_%' and enabled) then raise exception 'P2 campaigns must install disabled';end if;
 insert into public.spry_contacts(id,email,name,stage,source) values(cid,'p2-engagement-'||cid::text||'@example.invalid','Synthetic engagement fixture','profile_completed','fixture');
 insert into public.spry_contact_events(id,contact_id,kind,payload,created_at) values(gen_random_uuid(),cid,'profile','{"marketing":true,"sample_engagement":{"kind":"requested_preview_followup","case":"solo-consultant"},"acquisition_context":{"scope":"business","buyer":"solo"}}',now()-interval '5 days');
 update public.spry_launch_settings set started_at=now()-interval '6 days' where id;
 update public.spry_campaign_templates set enabled=true where kind in ('p2_sample','profile_results');
 insert into public.spry_marketing_preferences(contact_id,consent_at,unsubscribe_token) values(cid,now()-interval '5 days',tok);
 if exists(select 1 from public.spry_lifecycle_eligible where contact_id=cid and kind in ('p2_sample','profile_results')) then raise exception 'sample-only unconfirmed request triggered email';end if;
 update public.spry_marketing_preferences set confirmed_at=now()-interval '5 days' where contact_id=cid;
 if not exists(select 1 from public.spry_p2_acquisition_eligible where contact_id=cid and kind='p2_sample') or exists(select 1 from public.spry_lifecycle_eligible where contact_id=cid and kind='profile_results') then raise exception 'sample eligibility or transaction suppression invalid';end if;
 r:=public.spry_p2_engagement_summary();if not exists(select 1 from jsonb_array_elements(r->'samples') x where x->>'sample_case'='solo-consultant' and (x->>'confirmed_contacts')::integer>=1) then raise exception 'missing observed request aggregate';end if;
 update public.spry_marketing_preferences set unsubscribed_at=now() where contact_id=cid;
 if exists(select 1 from public.spry_p2_acquisition_eligible where contact_id=cid) then raise exception 'opt-out suppression failed';end if;
 if has_function_privilege('anon','public.spry_p2_engagement_summary()','EXECUTE') or has_function_privilege('authenticated','public.spry_p2_engagement_summary()','EXECUTE') then raise exception 'private engagement aggregate exposed';end if;
end $$;
rollback;
