-- Rollback-only PostgreSQL regression for revision-request-customer.sql: the founder sees who the customer is.
begin;
update public.spry_retention_policy set files_cutover_at=now()-interval '60 days';
set local session_replication_role=replica;
insert into auth.users(id,email) values('a9200000-0000-4000-8000-0000000000aa','test-revcust-helper@example.invalid');
insert into public.spry_clients(id,name) values('a9200000-0000-4000-8000-000000000001','TEST Cypress Air'),('a9200000-0000-4000-8000-000000000002','TEST No Contact');
insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,owner_notes,published_at)
 values('a9200000-0000-4000-8000-000000000001','TEST','TEST',repeat('a',64),'{"prepared_for":"TEST Dana Cole Consulting"}','TEST',now()-interval '1 day');
insert into public.spry_contacts(id,client_id,email,name,source,created_at) values
 ('a9200000-0000-4000-8000-000000000101','a9200000-0000-4000-8000-000000000001','test-revcust-early@example.invalid','TEST Early Lead','test',now()-interval '30 days'),
 ('a9200000-0000-4000-8000-000000000102','a9200000-0000-4000-8000-000000000001','test-revcust-buyer@example.invalid','TEST Dana Cole','test',now()-interval '20 days');
insert into public.spry_orders(contact_id,kind,amount,status,paid_at) values('a9200000-0000-4000-8000-000000000102','assessment',150000,'paid',now()-interval '10 days');
insert into public.spry_memberships(client_id,user_id) values('a9200000-0000-4000-8000-000000000001','a9200000-0000-4000-8000-0000000000aa');
set local session_replication_role=origin;
set local role service_role;
do $$ declare c jsonb;r jsonb;rid uuid;nid uuid;lz uuid:=gen_random_uuid(); begin
 -- The paying contact wins over an earlier lead on the same workspace.
 c:=public.spry_revision_customer('a9200000-0000-4000-8000-000000000001');
 if c->>'email'<>'test-revcust-buyer@example.invalid' or c->>'name'<>'TEST Dana Cole' or c->>'business'<>'TEST Cypress Air' or c->>'prepared_for'<>'TEST Dana Cole Consulting' then raise exception 'customer wrong: %',c;end if;
 c:=public.spry_revision_customer('a9200000-0000-4000-8000-000000000002');
 if c->>'business'<>'TEST No Contact' or c->'email' is distinct from 'null'::jsonb then raise exception 'no-contact customer wrong: %',c;end if;
 if (public.spry_founder_revision_requests('a9200000-0000-4000-8000-000000000001')->'customer'->>'email')<>'test-revcust-buyer@example.invalid' then raise exception 'founder list has no customer';end if;
 -- The founder queue reads every workspace's customer at once (founder-queue-customer.sql), when that migration is in.
 if to_regprocedure('public.spry_founder_queue_customers(uuid[])') is not null then
  c:=public.spry_founder_queue_customers(array['a9200000-0000-4000-8000-000000000001','a9200000-0000-4000-8000-000000000002',null]::uuid[]);
  if c->'a9200000-0000-4000-8000-000000000001'->>'email'<>'test-revcust-buyer@example.invalid' or not (c ? 'a9200000-0000-4000-8000-000000000002') then raise exception 'queue customers wrong: %',c;end if;
 end if;
 -- The alert details carry the customer and who pressed send.
 r:=public.spry_submit_revision_items('a9200000-0000-4000-8000-000000000001','a9200000-0000-4000-8000-0000000000aa','[{"part":"Overview","wrong":"Ten or more characters of trouble."}]');
 rid:=(r->>'id')::uuid;
 update public.spry_wl_notifications set state='running',lease=lz where event_key='blueprint-urgent:revision-request:'||rid::text returning id into nid;
 r:=public.spry_revision_request_details(nid,lz);
 if r->'customer'->>'email'<>'test-revcust-buyer@example.invalid' or r->>'sent_by'<>'test-revcust-helper@example.invalid' then raise exception 'details wrong: %',r;end if;
end $$;
rollback;
