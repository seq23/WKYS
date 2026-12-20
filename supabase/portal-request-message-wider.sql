-- WKYS: the revision box's own limits (one box up to 5,000 characters, up to 10 items with a part and an "instead") are
-- bigger than the 3,000-character check spry_portal_requests.message was born with (portal-mvp.sql), so a long request
-- failed at insert. Her ruling 20 Dec 2026: "their ability to tell me about problems should be infinite". Widens the
-- check to 60,000 (10 items x 5,000 + parts, "instead" lines and labels). Loosening only: no row can fail it. Re-runnable.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
alter table public.spry_portal_requests drop constraint if exists spry_portal_requests_message_check;
alter table public.spry_portal_requests add constraint spry_portal_requests_message_check check(char_length(btrim(message)) between 1 and 60000);
insert into public.spry_schema_version(migration) values('portal-request-message-wider') on conflict do nothing;
commit;
