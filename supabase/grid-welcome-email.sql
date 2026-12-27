-- WKYS (her rulings 27 Dec 2026: "grid email approved", and on who gets it "#2 - new website sign ups"). The welcome
-- series becomes seven emails: steps 0 to 4 unchanged, step 5 is the agency-comparison grid on day 20, and the month-in
-- check-up moves to step 6 on day 30 with the same words. Additive: one more template row and a wider step check.
--
-- Deploy the code first, then run this file once (server/commercial.mjs works before and after it).
-- People already in the series keep their six emails: their queued step 5 is the check-up, so it moves to step 6 here
-- and they get no grid. Only people who confirm after this file runs get the grid. Running it again changes nothing.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
do $$
begin
 if exists(select 1 from public.spry_schema_version where migration='grid-welcome-email') then return; end if;
 -- The lock spry_marketing_claim takes: no job can be claimed while the steps are renumbered.
 perform pg_advisory_xact_lock(73945102);
 -- A mail being sent right now was claimed under the old numbering. Wait for it.
 if exists(select 1 from public.spry_marketing_jobs where state='running' and lease_until>now()) then
  raise exception 'GRID_MIGRATION_BUSY: a welcome email is being sent. Run this file again in ten minutes.';
 end if;
 alter table public.spry_marketing_jobs drop constraint spry_marketing_jobs_step_check;
 alter table public.spry_marketing_jobs add constraint spry_marketing_jobs_step_check check(step between 0 and 6);
 -- The check-up keeps its subject, words and on/off switch, under its new number.
 insert into public.spry_campaign_templates(kind,marketing,subject,body,enabled)
  select 'education_6',marketing,subject,body,enabled from public.spry_campaign_templates where kind='education_5'
  on conflict(kind) do nothing;
 if not exists(select 1 from public.spry_campaign_templates where kind='education_6') then
  raise exception 'GRID_MIGRATION_NO_CHECKUP: education_5 is missing, so there is no check-up to move.';
 end if;
 -- Step 5 sends the site's comparison grid (server/comparison-email.mjs); this row is its on/off switch. Its words are
 -- the approved email's own sentences, without a price, so nothing wrong can go out if older code ever reads them.
 update public.spry_campaign_templates set subject='Holding an agency quote? Check these six lines first',
  body=E'The agency hands you a report. We hand you the plan and the tools to build it.\n\nHold your quote up against these six lines before you sign it.\n\nSee the full comparison: https://wekeepyouspry.com/agency-ai-assessment-vs-ai-blueprint'
  where kind='education_5';
 -- Every state, so a later opt-in requeues the right mail. updated_at stays: the claim's daily cap and spacing read it.
 update public.spry_marketing_jobs set step=6 where step=5;
 execute $fn$
  create or replace function public.spry_marketing_confirm(p_hash text,p_unsubscribe uuid,p_unsubscribe_hash text) returns boolean language plpgsql security invoker set search_path='' as $body$
  declare cid uuid; begin
   update public.spry_marketing_preferences set confirmed_at=now(),confirmation_hash=null,unsubscribe_token=p_unsubscribe,unsubscribe_hash=p_unsubscribe_hash where confirmation_hash=p_hash and confirmed_at is null and consent_at>now()-interval '7 days' and unsubscribed_at is null and suppressed_at is null returning contact_id into cid;
   if cid is null then return false; end if;
   insert into public.spry_marketing_jobs(contact_id,step,due_at) select cid,n,now()+make_interval(days=>d) from (values(0,0),(1,2),(2,5),(3,8),(4,12),(5,20),(6,30)) v(n,d) on conflict do nothing;
   return true;
  end $body$
 $fn$;
 insert into public.spry_schema_version(migration) values('grid-welcome-email');
end $$;
commit;
