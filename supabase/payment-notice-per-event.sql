-- WKYS (her yes 28 Dec 2026: "yes fix the payment alert"). The payment alert's key was the order id, and the queue
-- drops a key it already holds, so only an order's FIRST payment event ever alerted: a refund or a dispute that came
-- after it sent nothing. The key of a payment_exception notice is now the event's own id. Every other category keeps
-- the key it had, and the notice still points at the order (target).
--
-- One function is replaced. No row is read, changed or added: the trigger queues only on INSERT, so no old event is
-- sent again. The same event delivered twice inserts no second row and would carry the same key.
--
-- Deploy first the code that reads an order's other payment events (server/founder-mail.mjs), then run this file.
-- Running it again changes nothing.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
create or replace function spry_private.wl_event() returns trigger language plpgsql security definer set search_path='' as $$ declare n jsonb:=to_jsonb(new); o jsonb; k text; t uuid; begin
 if tg_op='UPDATE' then o:=to_jsonb(old); end if;
 t:=case when coalesce(n->>'id','') ~ '^[0-9a-f-]{36}$' then (n->>'id')::uuid when coalesce(n->>'client_id','') ~ '^[0-9a-f-]{36}$' then (n->>'client_id')::uuid when coalesce(n->>'order_id','') ~ '^[0-9a-f-]{36}$' then (n->>'order_id')::uuid else null end;
 case tg_table_name
 when 'spry_contact_events' then k:=n->>'kind';
 when 'spry_orders' then if n->>'status'='paid' and (o is null or o->>'status' is distinct from 'paid') then k:=(n->>'kind')||'_paid'; end if;
 when 'spry_assessments' then if n->>'draft_status' in ('ready','failed') and n->>'draft_status' is distinct from o->>'draft_status' then k:='assessment_'||(n->>'draft_status'); elsif n->>'status'='submitted' and n->>'status' is distinct from o->>'status' then k:='intake_submitted'; end if;
 when 'spry_memberships' then if tg_op='INSERT' then k:='account_membership_created'; end if;
 when 'spry_agreement_acceptances' then if tg_op='INSERT' then k:='proposal_or_terms_accepted'; end if;
 when 'spry_payment_exceptions' then if tg_op='INSERT' then k:='payment_exception'; end if;
 when 'spry_automation_jobs' then if n->>'state'='failed' and n->>'state' is distinct from o->>'state' then k:='operational_failure'; end if;
 when 'spry_portal_requests' then k:='support_request';
 when 'spry_wl_items' then if tg_op='INSERT' and n->>'kind' in ('blocker','change','invoice','handover','deletion','evidence','message') then k:='fulfillment_'||(n->>'kind'); end if;
 when 'spry_wl_files' then if n->>'state'='quarantine' and n->>'state' is distinct from o->>'state' then k:='deliverable_submitted'; end if;
 when 'spry_wl_projects' then if n->>'state' in ('accepted','declined') and n->>'state' is distinct from o->>'state' then k:='work_order_'||(n->>'state'); end if;
 when 'spry_wl_publications' then if n->>'state' in ('accepted','revision') and n->>'state' is distinct from o->>'state' then k:='customer_'||(n->>'state'); end if;
 else null; end case;
 if k is not null then perform spry_private.wl_enqueue(tg_table_name||':'||coalesce(case when tg_table_name='spry_payment_exceptions' then n->>'event_id' end,t::text,n->>'event_id',n->>'id','unknown')||':'||k||':'||coalesce(n->>'revision',n->>'user_id',''),k,t); end if; return new;
end $$;
insert into public.spry_schema_version(migration) values('payment-notice-per-event') on conflict do nothing;
commit;
