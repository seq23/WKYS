-- Buyer emails: one name and one time for the questions (owner's calls, 22 Dec 2026: "written intake" everywhere, about
-- 45 minutes everywhere). The old words read like a live call and named 15 minutes. Each swap runs only where the old
-- text is present, so an edited template keeps its edits. Idempotent. Additive: no table or column changes.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
update public.spry_campaign_templates set updated_at=now(),body=replace(body,'Your private workspace is ready whenever you have 15 minutes to complete your 5-step discovery interview.','Your private workspace is ready whenever you are. Your written intake is 5 steps and takes about 45 minutes in total; it saves as you go, so you can split it up. No call needed.') where position('Your private workspace is ready whenever you have 15 minutes to complete your 5-step discovery interview.' in body)>0;
update public.spry_campaign_templates set updated_at=now(),body=replace(body,'Complete your 5-step executive discovery interview inside the portal.','Complete your written intake inside the portal: 5 steps, about 45 minutes in total, saved as you go.') where position('Complete your 5-step executive discovery interview inside the portal.' in body)>0;
update public.spry_campaign_templates set updated_at=now(),body=replace(body,'our team has received your discovery interview answers','our team has received your written intake') where position('our team has received your discovery interview answers' in body)>0;
update public.spry_campaign_templates set updated_at=now(),body=replace(body,'Alex is right inside the portal to interview you or help draft any answer','Alex, our AI guide, is right inside the portal to help you draft any answer') where position('Alex is right inside the portal to interview you or help draft any answer' in body)>0;
insert into public.spry_schema_version(migration) values('written-intake-emails') on conflict do nothing;
commit;
