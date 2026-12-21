-- WKYS: a $0 (comped) Blueprint buyer gets every service email a paid buyer gets (found on the live walk 21 Dec 2026: a revised
-- Blueprint was published for a TEST100 order and no email was ever due). blueprint-comped-lifecycle.sql opened only the first
-- "Blueprint ready" and "intake received"; these five still read status='paid' alone: the revised-Blueprint email
-- (spry_lifecycle_eligible, revision arm), the daily download reminder, the deletion countdown, "files deleted", and the saved
-- intake reminders. Service emails only. Referral gift, consultation, follow-ups and every revenue figure keep the paid check.
-- Second cause, same email, paying buyers too: the revision arm INNER JOINed spry_marketing_preferences, a row that exists only
-- for someone who opted in to marketing, so a buyer who never did was never told their revision was ready. It is now a LEFT
-- JOIN like every other service email; a suppressed address (suppressed_at) and a service opt-out still stop it.
-- One email per delivered version: with the opt-in gone, a FIRST delivery at revision 2 or later (the founder edited before
-- sending) would be due twice, as "once" and as "revision-N". The "once" arm now steps aside exactly while the revision arm
-- covers the published version; every reader of the key (delivery status, watch, resend) already looks up revision-N there.
-- The email follows the version that was DELIVERED (the latest publication), not the newest draft: a private draft opened within
-- minutes of a delivery, even one that failed, used to hide the delivered version and its email never went.
-- Each view is read from the live database and one anchor is replaced exactly once; already applied is a no-op; anything else
-- rolls the file back. Same columns, options and grants. No row changes.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
do $$
declare v text;d text;a text;b text;hits integer;opts text;
begin
 d:=pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,false);
 a:=' JOIN spry_marketing_preferences preference ON (((preference.contact_id = c.id) AND (preference.suppressed_at IS NULL))))';
 b:=' LEFT JOIN spry_marketing_preferences preference ON ((preference.contact_id = c.id)))';
 if position(b in d)=0 then
  hits:=(length(d)-length(replace(d,a,'')))/length(a);
  if hits<>1 or (length(d)-length(replace(d,'((h.revision > 1) AND ','')))/length('((h.revision > 1) AND ')<>1 then raise exception 'comped-service-emails: revision arm not found once (%)',hits;end if;
  execute 'create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as '||replace(replace(d,a,b),'((h.revision > 1) AND ','((h.revision > 1) AND (preference.suppressed_at IS NULL) AND ');
 end if;
 d:=pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,false);
 a:='(cur.revision = h.revision)';b:='(r.revision = cur.revision)';
 if position('delivered_version' in d)=0 then
  if (length(d)-length(replace(d,a,'')))/length(a)<>1 or (length(d)-length(replace(d,b,'')))/length(b)<>1 then raise exception 'comped-service-emails: revision arm joins not found once';end if;
  execute 'create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as '||replace(replace(d,a,
   '(h.revision = (SELECT max(delivered_version.revision) FROM public.spry_blueprint_publication_history delivered_version WHERE delivered_version.client_id = h.client_id))'),b,'(r.revision = h.revision)');
 end if;
 d:=pg_get_viewdef('public.spry_lifecycle_eligible'::regclass,false);
 a:='WHERE ((c.due_at >= c.started_at) AND ';
 if position('one_email_per_version' in d)=0 then
  hits:=(length(d)-length(replace(d,a,'')))/length(a);
  if hits<>1 then raise exception 'comped-service-emails: candidate filter found % times, expected 1',hits;end if;
  execute 'create or replace view public.spry_lifecycle_eligible with (security_invoker=true) as '||replace(d,a,a||
   '(NOT (c.kind = ''blueprint_ready'' AND c.key = ''once'' AND EXISTS (SELECT 1 FROM public.spry_contacts one_email_per_version JOIN public.spry_blueprint_publication_history hi ON hi.client_id = one_email_per_version.client_id JOIN public.spry_assessment_publications pb ON pb.client_id = hi.client_id AND pb.report_sha256 = hi.report_sha256 WHERE one_email_per_version.id = c.contact_id AND hi.revision > 1 AND hi.revision = (SELECT max(newest.revision) FROM public.spry_blueprint_publication_history newest WHERE newest.client_id = hi.client_id)))) AND ');
 end if;
 foreach v in array array['spry_lifecycle_eligible','spry_files_reminder_eligible','spry_files_deleted_eligible','spry_delivery_drip_eligible','spry_intake_autosave_eligible'] loop
  d:=pg_get_viewdef(('public.'||v)::regclass,false);
  a:='((o.contact_id = '||case when v='spry_lifecycle_eligible' then 'c' else 'sc' end||'.id) AND (o.kind = ''assessment''::text) AND (o.status = ''paid''::text))';
  b:=replace(a,'(o.status = ''paid''::text)','(o.status = ANY (ARRAY[''paid''::text, ''comped''::text]))');
  if position(b in d)>0 then continue;end if;
  hits:=(length(d)-length(replace(d,a,'')))/length(a);
  if hits<>1 then raise exception 'comped-service-emails: % has % paid checks to open, expected 1',v,hits;end if;
  select coalesce(' with ('||array_to_string(reloptions,',')||')','') into opts from pg_class where oid=('public.'||v)::regclass;
  execute 'create or replace view public.'||v||opts||' as '||replace(d,a,b);
 end loop;
end $$;
insert into public.spry_schema_version(migration) values('comped-service-emails') on conflict do nothing;
commit;
