-- Rollback-only regression for referral-gift-email.sql: the dedicated gift email exists and is in the lifecycle view.
begin;
do $$ begin
 if not exists(select 1 from public.spry_campaign_templates where kind='referral_gift' and marketing and enabled and position('{{REFERRAL_BLOCK}}' in body)>0) then raise exception 'referral_gift template missing';end if;
 if position('spry_referral_gift_eligible' in pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,true))=0 then raise exception 'referral_gift not in lifecycle view';end if;
end $$;
rollback;
