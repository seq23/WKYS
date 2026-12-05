-- Paying customers get a welcome with their receipt. Before this, both welcome templates were off in production, so a
-- customer who paid $1,500 or $10,000 heard nothing from the app. This turns on the two transactional welcomes and gives
-- them plain, phone-friendly wording. The receipt lines (amount, date, reference) come from the paid order at send time
-- (server/launch.mjs receiptLines). Changes only these two template rows; re-runnable; no table, grant or customer row changes.
-- Sending still needs the founder's launch switches (spry_launch_settings.campaigns_enabled and
-- spry_automation_settings.email_enabled), which this migration does not touch.
begin;
update public.spry_campaign_templates set enabled=true,marketing=false,updated_at=now(),
 subject='Payment received: your SPRY AI Blueprint has started',
 body=$b$Thank you. Your payment for the SPRY AI Blueprint is confirmed.

What happens next
1. Sign in. A separate email titled "Your private We Keep You Spry workspace" has your first sign-in link.
2. Answer the intake questions in your workspace.
3. We write your Blueprint, a person on our team reviews it, and we email you when it is ready.

An eligible Blueprint payment may count toward the $10,000 SPRY AI Transformation.$b$
where kind='assessment_welcome';
update public.spry_campaign_templates set enabled=true,marketing=false,updated_at=now(),
 subject='Payment received: your SPRY AI Transformation',
 body=$b$Thank you. Your payment for the SPRY AI Transformation is confirmed, and your signed agreement is on file.

What happens next
1. Sign in to your private workspace. Your project plan and delivery details are there.
2. Write to your concierge to choose a kickoff time. Nothing is scheduled until we confirm a time with you.$b$
where kind='implementation_welcome';
do $$ begin
 if (select count(*) from public.spry_campaign_templates where kind in ('assessment_welcome','implementation_welcome') and enabled and not marketing and subject like 'Payment received:%')<>2 then
  raise exception 'customer welcome templates missing';
 end if;
end $$;
commit;
