-- Rollback-only regression for grid-welcome-email.sql: a new confirmation gets seven dated emails, and both the grid row
-- and the moved check-up exist as marketing templates.
begin;
do $$
declare c uuid; h text:='grid_smoke_'||gen_random_uuid()::text; em text:=gen_random_uuid()::text||'@example.invalid'; schedule text; begin
 c:=public.spry_capture(gen_random_uuid(),em,'Rollback smoke','','profile','{"marketing":true}'::jsonb);
 if not public.spry_marketing_optin(c,h) then raise exception 'optin'; end if;
 if not public.spry_marketing_confirm(h,gen_random_uuid(),h||'_unsubscribe') then raise exception 'confirm'; end if;
 select string_agg(step||':'||round(extract(epoch from due_at-now())/86400)::int,',' order by step) into schedule from public.spry_marketing_jobs where contact_id=c;
 if schedule is distinct from '0:0,1:2,2:5,3:8,4:12,5:20,6:30' then raise exception 'welcome schedule %',schedule; end if;
 if (select count(*) from public.spry_campaign_templates where kind in ('education_5','education_6') and marketing)<>2 then raise exception 'grid or check-up template missing'; end if;
 if (select subject from public.spry_campaign_templates where kind='education_5') is not distinct from (select subject from public.spry_campaign_templates where kind='education_6') then raise exception 'check-up not moved'; end if;
end $$;
rollback;
