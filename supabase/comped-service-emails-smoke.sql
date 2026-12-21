-- Rollback-only regression for comped-service-emails.sql. Reads definitions only.
begin;
do $$
declare v text;
begin
 foreach v in array array['spry_lifecycle_eligible','spry_files_reminder_eligible','spry_files_deleted_eligible','spry_delivery_drip_eligible','spry_intake_autosave_eligible'] loop
  if position('(o.status = ANY (ARRAY[''paid''::text, ''comped''::text]))' in pg_get_viewdef(('public.'||v)::regclass,false))=0 then raise exception '% still leaves out comped buyers',v;end if;
  if not exists(select 1 from pg_class where oid=('public.'||v)::regclass and reloptions::text like '%security_invoker=true%') then raise exception '% lost security_invoker',v;end if;
 end loop;
 if position('LEFT JOIN spry_marketing_preferences preference' in pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,false))=0 or position('(preference.suppressed_at IS NULL)' in pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,false))=0 then raise exception 'the revised-Blueprint email still needs a marketing opt-in, or lost its suppression check';end if;
 if position('one_email_per_version' in pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,false))=0 then raise exception 'a first delivery at revision 2 would be emailed twice';end if;
 if position('delivered_version' in pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,false))=0 then raise exception 'a newer draft would hide the delivered version from its email';end if;
 if position('comped' in pg_get_viewdef('public.spry_referral_gift_eligible'::regclass,false))>0 then raise exception 'the referral gift must stay paid-only';end if;
end $$;
rollback;
