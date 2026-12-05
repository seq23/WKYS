-- Additive migration; apply after portal-founder.sql in staging first.
begin;
alter table public.spry_clients add column service_tier text not null default 'implementation' check(service_tier in ('assessment','implementation','suspended'));
create table public.spry_contacts (
 id uuid primary key default gen_random_uuid(), email text not null unique check(email=lower(btrim(email)) and length(email)<=254),
 name text not null, company text not null default '', stage text not null default 'new_inquiry' check(stage in ('new_inquiry','profile_completed','assessment_offered','assessment_paid','intake_in_progress','intake_complete','founder_review','blueprint_delivered','proposal_issued','implementation','graduated','closed')),
 source text not null, invite_status text not null default 'not_sent' check(invite_status in ('not_sent','sending','sent','needs_review')), invite_updated_at timestamptz, notes text not null default '', client_id uuid unique references public.spry_clients(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.spry_contact_events (id uuid primary key, contact_id uuid not null references public.spry_contacts(id), kind text not null, payload jsonb not null default '{}', created_at timestamptz not null default now());
create table public.spry_orders (id uuid primary key default gen_random_uuid(), contact_id uuid not null references public.spry_contacts(id), kind text not null check(kind in ('assessment','implementation')), amount integer not null check(amount>0), status text not null default 'pending' check(status in ('pending','paid','refunded')), stripe_session text unique, proposal_revision integer, created_at timestamptz not null default now(), paid_at timestamptz);
create unique index spry_order_one_active on public.spry_orders(contact_id,kind) where status in ('pending','paid');
create table public.spry_assessments (client_id uuid primary key references public.spry_clients(id) on delete cascade, answers jsonb not null default '{}', status text not null default 'intake' check(status in ('intake','submitted','review','published')), ai_consent_at timestamptz, draft_status text not null default 'idle' check(draft_status in ('idle','running','ready','failed')), draft_error text not null default '', draft text not null default '', report text not null default '', proposal text not null default '', proposal_approved boolean not null default false, revision integer not null default 0, updated_at timestamptz not null default now());
create table public.spry_assessment_publications (client_id uuid primary key references public.spry_clients(id) on delete cascade, report text not null, proposal text not null default '', published_at timestamptz not null default now());
create table public.spry_funnel_audit (id bigint generated always as identity primary key, actor uuid, action text not null, target uuid, created_at timestamptz not null default now());
do $$ declare t text; begin foreach t in array array['spry_contacts','spry_contact_events','spry_orders','spry_assessments','spry_assessment_publications','spry_funnel_audit'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 execute format('create policy funnel_founder_read on public.%I for select to authenticated using(exists(select 1 from public.spry_founders where user_id=(select auth.uid())))',t);
end loop; end $$;
grant select,insert,update on public.spry_clients,public.spry_memberships to service_role;
grant usage,select on sequence public.spry_funnel_audit_id_seq to service_role;
-- Existing workspaces retain implementation access. New paid assessment workspaces are explicitly restricted.
-- Restrictive policies apply even if another permissive membership policy exists.
do $$ declare t text; begin foreach t in array array['spry_systems','spry_guides','spry_portal_milestones'] loop
 execute format('create policy funnel_tier_read on public.%I as restrictive for select to authenticated using(exists(select 1 from public.spry_founders where user_id=(select auth.uid())) or exists(select 1 from public.spry_clients c where c.id=client_id and c.service_tier=''implementation''))',t);
end loop; end $$;
create policy funnel_active_client on public.spry_clients as restrictive for select to authenticated using(service_tier<>'suspended' or exists(select 1 from public.spry_founders where user_id=(select auth.uid())));
create policy funnel_active_requests on public.spry_portal_requests as restrictive for all to authenticated using(exists(select 1 from public.spry_founders where user_id=(select auth.uid())) or exists(select 1 from public.spry_clients c where c.id=client_id and c.service_tier<>'suspended')) with check(exists(select 1 from public.spry_founders where user_id=(select auth.uid())) or exists(select 1 from public.spry_clients c where c.id=client_id and c.service_tier<>'suspended'));
create policy funnel_published_member on public.spry_assessment_publications for select to authenticated using(exists(select 1 from public.spry_memberships m join public.spry_clients c on c.id=m.client_id where m.client_id=spry_assessment_publications.client_id and m.user_id=(select auth.uid()) and c.service_tier<>'suspended'));
-- Protect tier from direct founder REST edits; trusted service functions manage it.
revoke insert,update on public.spry_clients from authenticated;
grant insert(name,objectives,scope,phase,next_step,start_date,end_date,progress_override),update(name,objectives,scope,phase,next_step,start_date,end_date,progress_override) on public.spry_clients to authenticated;
-- Founder dashboard aggregates all contacts and paid orders, not just the displayed page.
create function public.spry_funnel_metrics() returns jsonb language sql security invoker set search_path='' as $$
 select jsonb_build_object('contacts',(select count(*) from public.spry_contacts),'assessment_paid',(select count(*) from public.spry_orders where kind='assessment' and status='paid'),'implementation_paid',(select count(*) from public.spry_orders where kind='implementation' and status='paid'),'paid_cents',(select coalesce(sum(amount),0) from public.spry_orders where status='paid'),'stages',(select coalesce(jsonb_object_agg(stage,n),'{}'::jsonb) from (select stage,count(*) n from public.spry_contacts group by stage) x));
$$;
revoke all on function public.spry_funnel_metrics() from public,anon,authenticated;
grant execute on function public.spry_funnel_metrics() to service_role;
-- Service-only capture: idempotent event + normalized email grouping. Email is NOT an entitlement.
create function public.spry_capture(p_id uuid,p_email text,p_name text,p_company text,p_kind text,p_payload jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare cid uuid; existing uuid; begin
 if p_kind not in ('inquiry','profile') then raise exception 'invalid source'; end if;
 select contact_id into existing from public.spry_contact_events where id=p_id;
 if existing is not null then
  if not exists(select 1 from public.spry_contacts where id=existing and email=lower(btrim(p_email))) then raise exception 'reference mismatch'; end if;
  return existing;
 end if;
 insert into public.spry_contacts(email,name,company,source,stage) values(lower(btrim(p_email)),p_name,p_company,p_kind,case when p_kind='profile' then 'profile_completed' else 'new_inquiry' end)
 on conflict(email) do update set updated_at=now() returning id into cid;
 insert into public.spry_contact_events(id,contact_id,kind,payload) values(p_id,cid,p_kind,p_payload) on conflict(id) do nothing;
 update public.spry_contacts set stage='profile_completed' where id=cid and p_kind='profile' and stage='new_inquiry';
 return cid;
end $$;
-- A verified Stripe event is applied atomically; callers must validate signature and exact session.
create function public.spry_apply_payment(p_order uuid,p_session text,p_amount integer,p_email text) returns uuid language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; c public.spry_contacts%rowtype; wid uuid; begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.amount<>p_amount or o.status='refunded' or (o.stripe_session is not null and o.stripe_session<>p_session) then raise exception 'payment mismatch'; end if;
 select * into c from public.spry_contacts where id=o.contact_id for update;
 if c.email<>lower(btrim(p_email)) then raise exception 'email mismatch'; end if;
 if o.status='paid' then return c.client_id; end if;
 wid:=c.client_id;
 if o.kind='assessment' then
  if wid is null then insert into public.spry_clients(name,service_tier,phase) values(c.name,'assessment','Assessment') returning id into wid; end if;
  insert into public.spry_assessments(client_id) values(wid) on conflict do nothing;
  update public.spry_contacts set client_id=wid,stage='assessment_paid',updated_at=now() where id=c.id;
 else
  if wid is null or not exists(select 1 from public.spry_assessments where client_id=wid and proposal_approved and status='published' and revision=o.proposal_revision) then raise exception 'proposal missing'; end if;
  update public.spry_clients set service_tier='implementation',phase='Implementation' where id=wid and service_tier='assessment';
  if not found then raise exception 'invalid upgrade'; end if;
  update public.spry_contacts set stage='implementation',updated_at=now() where id=c.id;
 end if;
 update public.spry_orders set status='paid',stripe_session=p_session,paid_at=now() where id=o.id;
 insert into public.spry_funnel_audit(action,target) values('payment_'||o.kind,wid);
 return wid;
end $$;
-- Atomic reviewed publication; prohibit changing a proposal while an implementation order is active.
create function public.spry_publish_assessment(p_client uuid,p_revision integer,p_report text,p_proposal text,p_approved boolean,p_actor uuid) returns void language plpgsql security invoker set search_path='' as $$
declare a public.spry_assessments%rowtype; c public.spry_contacts%rowtype; begin
 select * into c from public.spry_contacts where client_id=p_client for update;
 select * into a from public.spry_assessments where client_id=p_client for update;
 if not found or a.revision<>p_revision or a.status not in ('submitted','review','published') then raise exception 'assessment conflict'; end if;
 if exists(select 1 from public.spry_orders where contact_id=c.id and kind='implementation' and status in ('pending','paid')) then raise exception 'implementation order exists'; end if;
 update public.spry_assessments set draft=p_report,report=p_report,proposal=p_proposal,proposal_approved=p_approved,status='published',revision=revision+1,updated_at=now() where client_id=p_client;
 insert into public.spry_assessment_publications(client_id,report,proposal) values(p_client,p_report,case when p_approved then p_proposal else '' end) on conflict(client_id) do update set report=excluded.report,proposal=excluded.proposal,published_at=now();
 update public.spry_contacts set stage=case when p_approved then 'proposal_issued' else 'blueprint_delivered' end,updated_at=now() where id=c.id;
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'report_publish',p_client);
end $$;
create function public.spry_upgrade_order(p_contact uuid,p_revision integer,p_actor uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare c public.spry_contacts%rowtype; a public.spry_assessments%rowtype; oid uuid; begin
 select * into c from public.spry_contacts where id=p_contact for update;
 select * into a from public.spry_assessments where client_id=c.client_id for update;
 if not found or a.revision<>p_revision or a.status<>'published' or not a.proposal_approved then raise exception 'proposal changed'; end if;
 if not exists(select 1 from public.spry_orders where contact_id=p_contact and kind='assessment' and status='paid') then raise exception 'assessment not paid'; end if;
 select id into oid from public.spry_orders where contact_id=p_contact and kind='implementation' and status='pending';
 if oid is null then
 insert into public.spry_orders(contact_id,kind,amount,proposal_revision) values(p_contact,'implementation',850000,p_revision) returning id into oid;
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'proposal_accepted',c.client_id);
 end if;
 return oid;
end $$;
-- Called only by trusted gateway with an authenticated, confirmed email from Auth, not browser input.
create function public.spry_claim_workspace(p_user uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 insert into public.spry_memberships(client_id,user_id)
 select c.client_id,u.id from public.spry_contacts c join auth.users u on lower(u.email)=c.email join public.spry_orders o on o.contact_id=c.id and o.kind='assessment' and o.status='paid' where u.id=p_user and u.email_confirmed_at is not null and c.client_id is not null on conflict do nothing;
end $$;
-- Service role cannot necessarily read auth.users; use a tightly scoped security-definer function with execution restricted to service_role.
alter function public.spry_claim_workspace(uuid) security definer;
revoke all on function public.spry_capture(uuid,text,text,text,text,jsonb),public.spry_apply_payment(uuid,text,integer,text),public.spry_claim_workspace(uuid),public.spry_publish_assessment(uuid,integer,text,text,boolean,uuid),public.spry_upgrade_order(uuid,integer,uuid) from public,anon,authenticated;
grant execute on function public.spry_capture(uuid,text,text,text,text,jsonb),public.spry_apply_payment(uuid,text,integer,text),public.spry_claim_workspace(uuid),public.spry_publish_assessment(uuid,integer,text,text,boolean,uuid),public.spry_upgrade_order(uuid,integer,uuid) to service_role;
commit;
