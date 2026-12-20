-- WKYS (her ask 20 Dec 2026): the $100 gift code "needs to be in the P.S. of every email we send and one dedicated email
-- about it". This adds the one dedicated email: once per paying buyer, 4 days after the Blueprint is first delivered
-- (a day no other WKYS email is due). It is a marketing email: by her yes 20 Dec 2026 it goes to every paying buyer
-- without a marketing confirmation, always with a one-click unsubscribe and the mailing address, never to anyone who
-- unsubscribed (server/launch.mjs GIFT_TO_ALL_BUYERS). Additive: one template row, one view, the
-- lifecycle view widened by a union. Re-runnable.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
insert into public.spry_campaign_templates(kind,marketing,subject,body,enabled) values
 ('referral_gift',true,'A $100 gift you can pass on',
  E'Thank you again for trusting us with your SPRY AI Blueprint.\n\nIf you know an owner or operator who would get as much out of one as you did, you can give them $100 off their own Blueprint. Your personal gift code is below. Share it by email, text or the link, with up to 3 people.\n\n{{REFERRAL_BLOCK}}\n\nNo obligation, and nothing for you to manage: they enter the code at checkout and the $100 comes off.',true)
on conflict(kind) do nothing;

create or replace view public.spry_referral_gift_eligible with (security_invoker=true) as
select sc.id contact_id,'referral_gift'::text kind,
 sc.id::text||':referral_gift:'||f.client_id::text dedupe_key,
 timezone('America/Chicago',date_trunc('day',timezone('America/Chicago',now()))) due_at
from (select h.client_id,min(h.published_at) first_at from public.spry_blueprint_publication_history h group by h.client_id) f
join public.spry_contacts sc on sc.client_id=f.client_id
cross join public.spry_launch_settings s
join public.spry_campaign_templates t on t.kind='referral_gift' and t.enabled
left join public.spry_marketing_preferences mp on mp.contact_id=sc.id
where s.id and f.first_at>=s.started_at
 and (timezone('America/Chicago',f.first_at))::date+4=(timezone('America/Chicago',now()))::date
 and not sc.service_email_opt_out and mp.suppressed_at is null
 and exists(select 1 from public.spry_orders o where o.contact_id=sc.id and o.kind='assessment' and o.status='paid' and o.amount>=100000 and o.blueprint_test_promotion_id is null);
revoke all on public.spry_referral_gift_eligible from public,anon,authenticated;
grant select on public.spry_referral_gift_eligible to service_role;

do $$ declare prior text; begin
 prior:=regexp_replace(pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,true),';[[:space:]]*$','');
 if prior is null then raise exception 'Existing lifecycle eligibility view required'; end if;
 if position('spry_referral_gift_eligible' in prior)=0 then
  execute 'create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as select e.* from ('||prior||') e union all select * from public.spry_referral_gift_eligible';
 end if;
end $$;

insert into public.spry_schema_version(migration) values('referral-gift-email') on conflict do nothing;
commit;
