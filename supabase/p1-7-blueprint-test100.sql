-- P1.7 complimentary Blueprint testing. Run on a paused/drained staging database first.
-- Zero-dollar testing is not paid revenue and cannot confer a Transformation credit.
-- Stripe promotion configured separately by owner: TEST100, 100% once, <=25 uses, expiry.
begin;
do $$ begin
 if not coalesce((select paused from public.spry_automation_settings where id),false)
 or exists(select 1 from public.spry_automation_jobs where state='running')
 then raise exception 'pause and drain workers before P1.7 migration'; end if;
end $$;
alter table public.spry_orders drop constraint if exists spry_orders_status_check;
alter table public.spry_orders add constraint spry_orders_status_check check(status in ('pending','paid','refunded','canceled','comped'));
alter table public.spry_orders add column if not exists blueprint_test_promotion_id text
 check(blueprint_test_promotion_id is null or blueprint_test_promotion_id ~ '^promo_[A-Za-z0-9]+$');
alter table public.spry_orders add column if not exists comped_at timestamptz;
alter table public.spry_orders add constraint spry_orders_comped_evidence_check check(
 status<>'comped' or (kind='assessment' and amount=150000 and comped_at is not null
 and paid_at is null and blueprint_test_promotion_id is not null and stripe_session is not null));
-- Existing active index already covers pending/paid. Do not rewrite historical paid receipts.
create unique index if not exists spry_one_comped_blueprint_per_contact
 on public.spry_orders(contact_id) where kind='assessment' and status='comped';
create table if not exists public.spry_blueprint_test_redemptions (
 order_id uuid primary key references public.spry_orders(id),
 session_id text not null unique check(session_id ~ '^cs_(live|test)_[A-Za-z0-9]+$'),
 event_id text not null unique check(event_id ~ '^evt_[A-Za-z0-9]+$'),
 promotion_id text not null check(promotion_id ~ '^promo_[A-Za-z0-9]+$'),
 contact_id uuid not null references public.spry_contacts(id),
 workspace_id uuid not null references public.spry_clients(id),
 amount_paid_cents integer not null default 0 check(amount_paid_cents=0),
 created_at timestamptz not null default now()
);
alter table public.spry_blueprint_test_redemptions enable row level security;
revoke all on public.spry_blueprint_test_redemptions from public,anon,authenticated,service_role;
grant select,insert on public.spry_blueprint_test_redemptions to service_role;

create or replace function public.spry_bind_blueprint_test_promotion(p_order uuid,p_promotion text,p_recovery_hash text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype;
begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.kind<>'assessment' or o.amount<>150000 or o.status<>'pending'
 or o.stripe_session is not null or o.paid_at is not null or o.comped_at is not null
 or o.checkout_recovery_hash is distinct from p_recovery_hash
 or p_recovery_hash is null or p_recovery_hash !~ '^[a-f0-9]{64}$'
 or p_promotion is null or p_promotion !~ '^promo_[A-Za-z0-9]+$'
 or (o.blueprint_test_promotion_id is not null and o.blueprint_test_promotion_id<>p_promotion)
 then raise exception 'discount order is unavailable';end if;
 if not exists(select 1 from public.spry_agreement_acceptances a
 join public.spry_agreement_templates t on t.id=a.template_id and t.kind='assessment'
 join public.spry_contacts c on c.id=o.contact_id and c.email=a.signer_email
 where a.order_id=o.id and a.contact_id=o.contact_id
 and t.body_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(t.body,'UTF8')),'hex')
 and length(btrim(t.counsel_reference)) between 8 and 200)
 then raise exception 'Blueprint agreement must be accepted';end if;
 update public.spry_orders set blueprint_test_promotion_id=p_promotion where id=o.id;
 return true;
end $$;
revoke all on function public.spry_bind_blueprint_test_promotion(uuid,text,text) from public,anon,authenticated;
grant execute on function public.spry_bind_blueprint_test_promotion(uuid,text,text) to service_role;

create or replace function public.spry_apply_blueprint_test_promotion(
 p_order uuid,p_session text,p_email text,p_promotion text,p_event text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; c public.spry_contacts%rowtype; w public.spry_clients%rowtype; prior public.spry_blueprint_test_redemptions%rowtype; wid uuid;
begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.kind<>'assessment' or o.amount<>150000 or o.blueprint_test_promotion_id is distinct from p_promotion
 or o.stripe_session is distinct from p_session or p_session !~ '^cs_(live|test)_[A-Za-z0-9]+$'
 or p_event !~ '^evt_[A-Za-z0-9]+$' or p_promotion !~ '^promo_[A-Za-z0-9]+$'
 or o.paid_at is not null then raise exception 'unverified complimentary order';end if;
 select * into c from public.spry_contacts where id=o.contact_id for update;
 if not found or c.stage='closed' or lower(p_email) is distinct from c.email then raise exception 'complimentary contact mismatch';end if;
 select * into prior from public.spry_blueprint_test_redemptions where order_id=o.id;
 if found then
  if o.status<>'comped' or prior.session_id is distinct from p_session or prior.promotion_id is distinct from p_promotion
  or prior.contact_id is distinct from c.id or c.client_id is distinct from prior.workspace_id then raise exception 'complimentary replay conflict';end if;
  return jsonb_build_object('state','applied','workspace',prior.workspace_id,'complimentary',true);
 end if;
 if o.status<>'pending' or o.comped_at is not null
 or exists(select 1 from public.spry_payment_exceptions e where e.order_id=o.id)
 or exists(select 1 from public.spry_financial_observations f where f.order_id=o.id)
 or exists(select 1 from public.spry_checkout_rotations r where r.order_id=o.id)
 or exists(select 1 from public.spry_checkout_event_receipts r where r.order_id=o.id)
 then raise exception 'complimentary checkout needs reconciliation'; end if;
 if not exists(select 1 from public.spry_agreement_acceptances a join public.spry_agreement_templates t on t.id=a.template_id and t.kind='assessment'
  where a.order_id=o.id and a.contact_id=c.id and a.signer_email=c.email and length(btrim(t.counsel_reference)) between 8 and 200
  and t.body_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(t.body,'UTF8')),'hex'))
 then raise exception 'Blueprint agreement missing';end if;
 wid:=c.client_id;
 if wid is not null then
  select * into w from public.spry_clients where id=wid for update;
  if not found or w.service_tier<>'assessment' then raise exception 'workspace needs review';end if;
 else
  insert into public.spry_clients(name,service_tier,phase) values(c.name,'assessment','Assessment') returning id into wid;
 end if;
 insert into public.spry_assessments(client_id) values(wid) on conflict do nothing;
 update public.spry_contacts set client_id=wid,stage='intake_in_progress',updated_at=now() where id=c.id;
 update public.spry_orders set status='comped',comped_at=now() where id=o.id;
 insert into public.spry_blueprint_test_redemptions(order_id,session_id,event_id,promotion_id,contact_id,workspace_id)
 values(o.id,p_session,p_event,p_promotion,c.id,wid);
 insert into public.spry_funnel_audit(action,target) values('blueprint_complimentary_test',wid);
 return jsonb_build_object('state','applied','workspace',wid,'complimentary',true);
end $$;
revoke all on function public.spry_apply_blueprint_test_promotion(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.spry_apply_blueprint_test_promotion(uuid,text,text,text,text) to service_role;

-- Preserve verified-email, active-workspace account access for both paid and free testers.
create or replace function public.spry_claim_workspace(p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 insert into public.spry_memberships(client_id,user_id)
 select c.client_id,u.id from public.spry_contacts c
 join auth.users u on lower(u.email)=c.email
 join public.spry_orders o on o.contact_id=c.id and o.kind='assessment' and o.status in ('paid','comped')
 join public.spry_clients w on w.id=c.client_id and w.service_tier<>'suspended'
 where u.id=p_user and u.email_confirmed_at is not null and c.stage<>'closed'
 and coalesce((pg_catalog.to_jsonb(u)->>'is_anonymous')::boolean,false)=false
 on conflict do nothing;
end $$;
revoke all on function public.spry_claim_workspace(uuid) from public,anon,authenticated;
grant execute on function public.spry_claim_workspace(uuid) to service_role;
commit;
