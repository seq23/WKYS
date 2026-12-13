begin;
-- Rollback-only PostgreSQL regression for blueprint-id-v7.sql (P6, PD142). Runs only on the disposable CI database after
-- the migration (never in production). Proves:
-- 1. First publication mints an ID in the PD142 shape; a caller-chosen ID is ignored.
-- 2. A revision (the upsert every publish path uses) and an attempt to overwrite or clear the ID keep the stored one.
-- 3. Two Blueprints never share an ID; the minting function is not callable by anon or authenticated.
-- 4. The proof record copies the ID and keeps it when the publication row later loses it.
set local session_replication_role=replica;
insert into auth.users(id,email) values('b1d00000-0000-4000-8000-0000000000aa','test-blueprint-id@example.invalid');
insert into public.spry_clients(id,name) values('b1d00000-0000-4000-8000-00000000000a','TEST Blueprint ID A'),('b1d00000-0000-4000-8000-00000000000b','TEST Blueprint ID B');
insert into public.spry_contacts(id,client_id,email,name,source) values
 ('b1d00000-0000-4000-8000-0000000001aa','b1d00000-0000-4000-8000-00000000000a','test-bpid-a@example.invalid','TEST A','test');
insert into public.spry_orders(id,contact_id,kind,amount,status,paid_at) values
 ('b1d00000-0000-4000-8000-0000000002aa','b1d00000-0000-4000-8000-0000000001aa','assessment',150000,'paid',now()-interval '2 days');
set local session_replication_role=origin;
-- The owner-approval guards are proven in their own fixtures; switched off here (rollback only, as file-deletion-v7-smoke
-- does) so the Blueprint ID trigger is the one under test. It stays on.
alter table public.spry_assessment_publications disable trigger spry_guard_publication_binding,disable trigger spry_p18_human_publication_insert,disable trigger spry_p18_human_publication_update,
 disable trigger spry_p18_a_copy_owner_note,disable trigger spry_p18_owner_note_snapshot_immutable;

do $$ declare id_a text; id_b text; begin
 insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json,blueprint_id)
  values('b1d00000-0000-4000-8000-00000000000a','TEST Blueprint A','TEST proposal',repeat('a',64),'{"t":"TEST"}','BP-2222-2222-2222');
 select blueprint_id into id_a from public.spry_assessment_publications where client_id='b1d00000-0000-4000-8000-00000000000a';
 if id_a is null or id_a !~ '^BP-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$' then raise exception 'first publication minted no PD142 ID: %',id_a; end if;
 if id_a='BP-2222-2222-2222' then raise exception 'a caller chose the Blueprint ID'; end if;
 -- A revision: the same upsert the publish paths run.
 insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json)
  values('b1d00000-0000-4000-8000-00000000000a','TEST Blueprint A revised','TEST proposal',repeat('b',64),'{"t":"TEST2"}')
  on conflict(client_id) do update set report=excluded.report,report_sha256=excluded.report_sha256,export_json=excluded.export_json;
 if (select blueprint_id from public.spry_assessment_publications where client_id='b1d00000-0000-4000-8000-00000000000a') is distinct from id_a then raise exception 'a revision changed the Blueprint ID'; end if;
 update public.spry_assessment_publications set blueprint_id=null where client_id='b1d00000-0000-4000-8000-00000000000a';
 update public.spry_assessment_publications set blueprint_id='BP-3333-3333-3333' where client_id='b1d00000-0000-4000-8000-00000000000a';
 if (select blueprint_id from public.spry_assessment_publications where client_id='b1d00000-0000-4000-8000-00000000000a') is distinct from id_a then raise exception 'an update cleared or replaced the Blueprint ID'; end if;
 insert into public.spry_assessment_publications(client_id,report,proposal,report_sha256,export_json)
  values('b1d00000-0000-4000-8000-00000000000b','TEST Blueprint B','TEST proposal',repeat('c',64),'{"t":"TEST"}');
 select blueprint_id into id_b from public.spry_assessment_publications where client_id='b1d00000-0000-4000-8000-00000000000b';
 if id_b is null or id_b=id_a then raise exception 'two Blueprints share an ID: % %',id_a,id_b; end if;
 if has_function_privilege('anon','spry_private.new_blueprint_id()','execute') or has_function_privilege('authenticated','spry_private.new_blueprint_id()','execute') then raise exception 'the ID minter is callable from the browser roles'; end if;
 -- The proof record carries the ID, and keeps it once recorded.
 perform spry_private.proof_refresh('b1d00000-0000-4000-8000-0000000002aa');
 if (select blueprint_id from public.spry_proof_records where order_id='b1d00000-0000-4000-8000-0000000002aa') is distinct from id_a then raise exception 'the proof record lacks the Blueprint ID'; end if;
 perform set_config('session_replication_role','replica',true);
 delete from public.spry_assessment_publications where client_id='b1d00000-0000-4000-8000-00000000000a';
 perform set_config('session_replication_role','origin',true);
 perform spry_private.proof_refresh('b1d00000-0000-4000-8000-0000000002aa');
 if (select blueprint_id from public.spry_proof_records where order_id='b1d00000-0000-4000-8000-0000000002aa') is distinct from id_a then raise exception 'the proof record lost its Blueprint ID'; end if;
end $$;

rollback;
