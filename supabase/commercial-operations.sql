-- Existing WKYS database only. Apply after funnel-automation.sql. Additive, transactional.
begin;
create table public.spry_commercial_settings (
 id boolean primary key default true check(id),
 marketing_enabled boolean not null default false, mailing_address text not null default '',
 research_enabled boolean not null default false, prospect_enabled boolean not null default false, prospect_query text not null default '', last_prospect_scan_at timestamptz, founder_mfa_required boolean not null default false,
 checkout_terms_required boolean not null default false, booking_url text not null default '',
 payment_reconciliation_enabled boolean not null default false,
 auto_restore_enabled boolean not null default false);
insert into public.spry_commercial_settings default values;
create table public.spry_marketing_preferences (
 contact_id uuid primary key references public.spry_contacts(id), consent_at timestamptz,
 confirmed_at timestamptz, unsubscribed_at timestamptz, suppressed_at timestamptz,
 confirmation_hash text unique, unsubscribe_hash text unique, unsubscribe_token uuid,
 created_at timestamptz not null default now());
create table public.spry_marketing_jobs (
 id uuid primary key default gen_random_uuid(), contact_id uuid not null references public.spry_contacts(id),
 step integer not null check(step between 0 and 5), due_at timestamptz not null,
 state text not null default 'queued' check(state in ('queued','running','done','skipped','failed')),
 lease_id uuid, lease_until timestamptz, provider_id text unique, error_code text not null default '',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(contact_id,step));
create index spry_marketing_due on public.spry_marketing_jobs(state,due_at);
create table public.spry_email_events(event_id text primary key, provider_id text not null, event_type text not null, created_at timestamptz not null default now());
create table public.spry_technology_evidence (
 product text primary key, source_url text not null, evidence text not null, evidence_hash text not null,
 checked_at timestamptz not null default now(), status text not null check(status in ('retrieved','unavailable')));
create table public.spry_prospect_evidence (
 id uuid primary key default gen_random_uuid(), source_url text unique not null, title text not null,
 snippet text not null, search_query text not null, state text not null default 'candidate' check(state in ('candidate','reviewed','dismissed')),
 discovered_at timestamptz not null default now(), checked_at timestamptz not null default now());
create table public.spry_agreement_templates (
 id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('assessment','implementation')),
 version integer not null check(version>0), body text not null check(length(body) between 50 and 30000),
 body_hash text not null, published_at timestamptz not null default now(), published_by uuid not null,
 unique(kind,version));
create table public.spry_agreement_acceptances (
 id uuid primary key default gen_random_uuid(), order_id uuid not null unique references public.spry_orders(id),
 template_id uuid not null references public.spry_agreement_templates(id), contact_id uuid not null references public.spry_contacts(id),
 actor uuid, signer_name text not null, signer_email text not null, proposal_snapshot text not null default '',
 accepted_at timestamptz not null default now());
create table public.spry_financial_observations (
 order_id uuid primary key references public.spry_orders(id), intent_id text not null,
 collected_cents bigint not null check(collected_cents>=0), refunded_cents bigint not null check(refunded_cents>=0),
 fee_cents bigint, dispute_state text not null check(dispute_state in ('none','open','won','lost','unknown')),
 currency text not null check(currency='usd'), observed_at timestamptz not null default now());
create table public.spry_payment_holds (
 client_id uuid primary key references public.spry_clients(id), prior_tier text not null check(prior_tier in ('assessment','implementation')),
 state text not null check(state in ('active','restored','manual')), reason text not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.spry_sandbox_receipts (
 session_id text primary key check(session_id like 'cs_test_%'), amount integer not null check(amount=150000),
 payment_status text not null, event_id text unique, observed_at timestamptz not null default now());
create table public.spry_operation_audit (
 id bigint generated always as identity primary key, actor uuid, operation text not null, table_name text not null,
 target text, changed_fields text[] not null default '{}', created_at timestamptz not null default now());
-- All new records are accessed by trusted, authenticated server routes, not browser REST.
do $$ declare t text; begin foreach t in array array['spry_commercial_settings','spry_marketing_preferences','spry_marketing_jobs','spry_email_events','spry_technology_evidence','spry_prospect_evidence','spry_agreement_templates','spry_agreement_acceptances','spry_financial_observations','spry_payment_holds','spry_sandbox_receipts','spry_operation_audit'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 execute format('grant select,insert,update on public.%I to service_role',t);
end loop; end $$;
revoke insert,update,delete on public.spry_operation_audit from service_role;
revoke update,delete on public.spry_agreement_templates,public.spry_agreement_acceptances,public.spry_email_events from service_role;
-- Audit rows are written exclusively by the private trigger function.
-- Explicit profile opt-in never makes imported inquiries eligible. Confirmation is required before campaigns.
create function public.spry_marketing_optin(p_contact uuid,p_hash text) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(73945101);
 if not exists(select 1 from public.spry_contact_events where contact_id=p_contact and kind='profile' and payload->>'marketing'='true') then return false; end if;
 if exists(select 1 from public.spry_marketing_preferences where contact_id=p_contact) then return false; end if;
 if (select count(*) from public.spry_marketing_preferences where created_at>now()-interval '1 day')>=50 then return false; end if;
 insert into public.spry_marketing_preferences(contact_id,consent_at,confirmation_hash) values(p_contact,now(),p_hash) on conflict do nothing;
 return found;
end $$;
create function public.spry_marketing_confirm(p_hash text,p_unsubscribe uuid,p_unsubscribe_hash text) returns boolean language plpgsql security invoker set search_path='' as $$
declare cid uuid; begin
 update public.spry_marketing_preferences set confirmed_at=now(),confirmation_hash=null,unsubscribe_token=p_unsubscribe,unsubscribe_hash=p_unsubscribe_hash where confirmation_hash=p_hash and confirmed_at is null and consent_at>now()-interval '7 days' and unsubscribed_at is null and suppressed_at is null returning contact_id into cid;
 if cid is null then return false; end if;
 insert into public.spry_marketing_jobs(contact_id,step,due_at) select cid,n,now()+make_interval(days=>d) from (values(0,0),(1,2),(2,5),(3,8),(4,12),(5,30)) v(n,d) on conflict do nothing;
 return true;
end $$;
create function public.spry_marketing_unsubscribe(p_hash text) returns boolean language plpgsql security invoker set search_path='' as $$
declare cid uuid; begin
 update public.spry_marketing_preferences set unsubscribed_at=coalesce(unsubscribed_at,now()) where unsubscribe_hash=p_hash returning contact_id into cid;
 if cid is null then return false; end if;
 update public.spry_marketing_jobs set state='skipped',updated_at=now() where contact_id=cid and state='queued';return true;
end $$;
create function public.spry_marketing_claim() returns setof public.spry_marketing_jobs language plpgsql security invoker set search_path='' as $$
begin
 perform pg_advisory_xact_lock(73945102);
 update public.spry_marketing_jobs set state='failed',error_code='LEASE_EXPIRED_REVIEW',lease_id=null,lease_until=null,updated_at=now() where state='running' and lease_until<now();
 if not exists(select 1 from public.spry_commercial_settings where id and marketing_enabled and length(btrim(mailing_address))>=10) or (select paused from public.spry_automation_settings where id) then return; end if;
 update public.spry_marketing_jobs j set state='skipped',updated_at=now() where j.state='queued' and (exists(select 1 from public.spry_orders o where o.contact_id=j.contact_id and o.status='paid') or exists(select 1 from public.spry_contacts c where c.id=j.contact_id and c.stage in ('closed','graduated','implementation')) or exists(select 1 from public.spry_marketing_preferences p where p.contact_id=j.contact_id and (p.unsubscribed_at is not null or p.suppressed_at is not null)));
 if (select count(*) from public.spry_marketing_jobs where state in ('done','running') and updated_at>now()-interval '1 day')>=50 then return; end if;
 return query with candidate as (select j.id from public.spry_marketing_jobs j join public.spry_marketing_preferences p on p.contact_id=j.contact_id where j.state='queued' and j.due_at<=now() and p.confirmed_at is not null and p.unsubscribed_at is null and p.suppressed_at is null and not exists(select 1 from public.spry_marketing_jobs earlier where earlier.contact_id=j.contact_id and earlier.step<j.step and (earlier.state<>'done' or earlier.updated_at>now()-interval '1 day')) order by j.due_at,j.id for update of j skip locked limit 1)
 update public.spry_marketing_jobs j set state='running',lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=now() from candidate where j.id=candidate.id returning j.*;
end $$;
create function public.spry_record_email_event(p_event text,p_provider text,p_type text,p_recipients text[]) returns void language plpgsql security invoker set search_path='' as $$
begin
 insert into public.spry_email_events(event_id,provider_id,event_type) values(p_event,p_provider,p_type) on conflict do nothing;
 if not found then return; end if;
 if p_type in ('email.bounced','email.complained') then
 update public.spry_marketing_preferences p set suppressed_at=now() from public.spry_contacts c where p.contact_id=c.id and c.email=any(p_recipients);
 update public.spry_contacts set service_email_opt_out=true where email=any(p_recipients);
 end if;
end $$;
-- Agreement acceptance must capture exact immutable version; repeat checkout cannot silently alter it.
create function public.spry_accept_agreement(p_order uuid,p_template uuid,p_actor uuid,p_signer text,p_email text,p_proposal text) returns boolean language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; t public.spry_agreement_templates%rowtype; c public.spry_contacts%rowtype; existing public.spry_agreement_acceptances%rowtype; begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.status<>'pending' then raise exception 'order unavailable'; end if;
 select * into t from public.spry_agreement_templates where id=p_template and kind=o.kind;
 if not found then raise exception 'agreement unavailable'; end if;
 select * into c from public.spry_contacts where id=o.contact_id;
 if c.email<>lower(btrim(p_email)) or length(btrim(p_signer)) not between 1 and 120 then raise exception 'signer mismatch'; end if;
 select * into existing from public.spry_agreement_acceptances where order_id=p_order;
 if found then return existing.template_id=p_template and existing.signer_email=c.email and existing.proposal_snapshot=p_proposal; end if;
 if exists(select 1 from public.spry_agreement_templates where kind=o.kind and version>t.version) then raise exception 'agreement changed'; end if;
 insert into public.spry_agreement_acceptances(order_id,template_id,contact_id,actor,signer_name,signer_email,proposal_snapshot) values(o.id,t.id,c.id,p_actor,btrim(p_signer),c.email,p_proposal);
 return true;
end $$;
-- Automatic restoration only for holds created by this reconciliation routine, never manual holds.
create function public.spry_observe_payment(p_order uuid,p_intent text,p_collected bigint,p_refunded bigint,p_fee bigint,p_dispute text) returns void language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; wid uuid; w public.spry_clients%rowtype; h public.spry_payment_holds%rowtype; bad boolean; complete boolean; begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.paid_at is null or o.stripe_payment_intent is distinct from p_intent or p_refunded>p_collected or p_collected<0 or p_refunded<0 then raise exception 'payment observation mismatch'; end if;
 select client_id into wid from public.spry_contacts where id=o.contact_id;
 select * into w from public.spry_clients where id=wid for update;
 insert into public.spry_financial_observations(order_id,intent_id,collected_cents,refunded_cents,fee_cents,dispute_state,currency) values(o.id,p_intent,p_collected,p_refunded,p_fee,p_dispute,'usd') on conflict(order_id) do update set collected_cents=excluded.collected_cents,refunded_cents=excluded.refunded_cents,fee_cents=excluded.fee_cents,dispute_state=excluded.dispute_state,observed_at=now();
 if wid is null then return; end if;
 bad:=exists(select 1 from public.spry_orders x join public.spry_financial_observations f on f.order_id=x.id where x.contact_id=o.contact_id and (f.dispute_state in ('open','lost') or f.collected_cents-f.refunded_cents<x.amount) and x.paid_at is not null);
 complete:=not exists(select 1 from public.spry_orders x left join public.spry_financial_observations f on f.order_id=x.id where x.contact_id=o.contact_id and x.paid_at is not null and (f.order_id is null or f.observed_at<now()-interval '1 day' or f.dispute_state not in ('none','won') or f.collected_cents-f.refunded_cents<x.amount));
 select * into h from public.spry_payment_holds where client_id=wid for update;
 if bad and w.service_tier in ('assessment','implementation') then
  insert into public.spry_payment_holds(client_id,prior_tier,state,reason) values(wid,w.service_tier,'active','Verified payment shortfall or dispute') on conflict(client_id) do update set prior_tier=excluded.prior_tier,state='active',reason=excluded.reason,updated_at=now() where spry_payment_holds.state<>'manual';
  update public.spry_clients set service_tier='suspended' where id=wid;
 elsif not bad and complete and h.state='active' and w.service_tier='suspended' and (select auto_restore_enabled from public.spry_commercial_settings where id) and not exists(select 1 from public.spry_payment_exceptions e join public.spry_orders x on x.id=e.order_id where x.contact_id=o.contact_id and e.state='suspended') then
  update public.spry_clients set service_tier=h.prior_tier where id=wid;
  update public.spry_payment_holds set state='restored',updated_at=now() where client_id=wid;
 end if;
end $$;
-- A manual suspension supersedes automatic restoration, including already-suspended workspaces.
create function public.spry_mark_manual_hold() returns trigger language plpgsql security invoker set search_path='' as $$
begin if new.state='suspended' and old.state is distinct from new.state then
 update public.spry_payment_holds h set state='manual',updated_at=now() from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id where o.id=new.order_id and h.client_id=c.client_id;
 end if; return new; end $$;
create trigger spry_manual_hold after update on public.spry_payment_exceptions for each row execute function public.spry_mark_manual_hold();
-- MFA policy can be activated after enrollment. The RPC returns only the current caller's allowed state.
create schema if not exists spry_private;
revoke all on schema spry_private from public,anon,authenticated;
grant usage on schema spry_private to authenticated;
create function spry_private.founder_session_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.spry_founders where user_id=(select auth.uid())) or not coalesce((select founder_mfa_required from public.spry_commercial_settings where id),true) or coalesce((select auth.jwt()->>'aal')='aal2',false)
$$;
revoke all on function spry_private.founder_session_allowed() from public,anon,authenticated;
grant execute on function spry_private.founder_session_allowed() to authenticated;
create function public.spry_founder_session_allowed() returns boolean language sql stable security invoker set search_path='' as $$ select spry_private.founder_session_allowed() $$;
revoke all on function public.spry_founder_session_allowed() from public,anon,authenticated;
grant execute on function public.spry_founder_session_allowed() to authenticated;
do $$ declare t text; begin foreach t in array array['spry_clients','spry_memberships','spry_systems','spry_guides','spry_portal_milestones','spry_portal_requests','spry_contacts','spry_contact_events','spry_orders','spry_assessments','spry_assessment_publications','spry_funnel_audit'] loop
 execute format('create policy spry_founder_mfa_gate on public.%I as restrictive for all to authenticated using ((select spry_private.founder_session_allowed())) with check ((select spry_private.founder_session_allowed()))',t);
end loop; end $$;
-- Audit mutations across both legacy and funnel tables. Store changed field names, not secrets/answers.
create function spry_private.audit_mutation() returns trigger language plpgsql security definer set search_path='' as $$
declare previous jsonb:='{}'; nextrow jsonb:='{}'; k text; fields text[]; begin
 if TG_OP<>'INSERT' then previous:=to_jsonb(old);end if;
 if TG_OP<>'DELETE' then nextrow:=to_jsonb(new);end if;
 select coalesce(array_agg(key order by key),'{}') into fields from jsonb_object_keys(previous||nextrow) key where previous->key is distinct from nextrow->key;
 insert into public.spry_operation_audit(actor,operation,table_name,target,changed_fields) values(auth.uid(),TG_OP,TG_TABLE_NAME,coalesce(nextrow->>'id',previous->>'id',nextrow->>'client_id',previous->>'client_id',nextrow->>'contact_id',previous->>'contact_id'),fields);
 if TG_OP='DELETE' then return old; end if;return new;
end $$;
revoke all on function spry_private.audit_mutation() from public,anon,authenticated;
do $$ declare t text; begin foreach t in array array['spry_clients','spry_memberships','spry_founders','spry_systems','spry_guides','spry_portal_milestones','spry_portal_requests','spry_contacts','spry_orders','spry_assessments','spry_assessment_publications','spry_automation_settings','spry_commercial_settings','spry_marketing_preferences','spry_marketing_jobs','spry_agreement_templates','spry_agreement_acceptances','spry_financial_observations','spry_payment_holds','spry_payment_exceptions','spry_automation_jobs','spry_contact_events','spry_funnel_audit','spry_technology_evidence','spry_prospect_evidence','spry_sandbox_receipts','spry_email_events'] loop
 execute format('create trigger spry_audit_mutation after insert or update or delete on public.%I for each row execute function spry_private.audit_mutation()',t);
end loop; end $$;
revoke all on function public.spry_marketing_optin(uuid,text),public.spry_marketing_confirm(text,uuid,text),public.spry_marketing_unsubscribe(text),public.spry_marketing_claim(),public.spry_record_email_event(text,text,text,text[]),public.spry_accept_agreement(uuid,uuid,uuid,text,text,text),public.spry_observe_payment(uuid,text,bigint,bigint,bigint,text),public.spry_mark_manual_hold() from public,anon,authenticated;
grant execute on function public.spry_marketing_optin(uuid,text),public.spry_marketing_confirm(text,uuid,text),public.spry_marketing_unsubscribe(text),public.spry_marketing_claim(),public.spry_record_email_event(text,text,text,text[]),public.spry_accept_agreement(uuid,uuid,uuid,text,text,text),public.spry_observe_payment(uuid,text,bigint,bigint,bigint,text) to service_role;
commit;
