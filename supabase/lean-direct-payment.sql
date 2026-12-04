-- Direct paid activation, preserving the shared event receipt and credit guards.
begin;
create or replace function public.spry_implementation_signature_ready(p_order uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id left join public.spry_assessments a on a.client_id=c.client_id left join public.spry_direct_transformations d on d.contact_id=c.id join public.spry_agreement_acceptances x on x.order_id=o.id and x.contact_id=c.id join public.spry_agreement_templates t on t.id=x.template_id and t.kind='implementation' join public.spry_external_signatures s on s.order_id=o.id and s.contact_id=c.id and s.acceptance_id=x.id and s.template_id=t.id
 where o.id=p_order and o.kind='implementation' and s.kind='implementation' and ((o.amount=850000 and a.status='published' and a.proposal_approved and a.revision=o.proposal_revision and a.proposal=x.proposal_snapshot) or (o.amount=1000000 and o.blueprint_credit_order_id is null and d.approved_at is not null and d.owner_id=x.actor and d.revision=o.proposal_revision and d.scope::text=x.proposal_snapshot)) and x.signer_email=c.email and s.signer_email=x.signer_email and s.signer_name=x.signer_name and s.state='completed' and s.provider_document_id is not null and s.verified_at is not null and s.source_sha256 ~ '^[a-f0-9]{64}$' and s.archive_sha256 ~ '^[a-f0-9]{64}$' and s.archive_path='signwell/'||s.id::text||'/'||s.provider_document_id::text||'.pdf' and s.archive_bytes between 100 and 20000000 and s.provider_snapshot->'test_mode'='false'::jsonb and s.provider_snapshot->>'id'=s.provider_document_id::text and lower(s.provider_snapshot->>'status')='completed' and s.provider_snapshot->'metadata'->>'wkys_order'=o.id::text and s.provider_snapshot->'metadata'->>'wkys_acceptance'=x.id::text and s.provider_snapshot->'metadata'->>'wkys_source_sha256'=s.source_sha256 and (o.amount=1000000 or exists(select 1 from public.spry_orders p where p.id=o.blueprint_credit_order_id and p.contact_id=o.contact_id and p.kind='assessment' and p.status='paid' and p.amount=150000 and not exists(select 1 from public.spry_financial_observations f where f.order_id=p.id and (f.collected_cents-f.refunded_cents<p.amount or f.dispute_state not in ('none','won'))))));
$$;
create or replace function public.spry_prepare_signed_checkout(p_order uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.status<>'pending' or not public.spry_implementation_signature_ready(o.id) then raise exception 'signature required'; end if;
 if not ((o.amount=1000000 and exists(select 1 from public.spry_contacts c where c.id=o.contact_id and c.client_id is null)) or (o.amount=850000 and exists(select 1 from public.spry_contacts c join public.spry_clients w on w.id=c.client_id where c.id=o.contact_id and w.service_tier='assessment'))) then raise exception 'inactive assessment'; end if;
 if o.signed_checkout_attempt_at is null then update public.spry_orders set signed_checkout_attempt_at=now() where id=o.id returning * into o; end if;
 return to_jsonb(o);
end $$;

create or replace function public.spry_bind_blueprint_credit() returns trigger
language plpgsql security invoker set search_path='' as $$
declare credit public.spry_orders%rowtype;
begin
 if tg_op='UPDATE' then
  if new.blueprint_credit_order_id is distinct from old.blueprint_credit_order_id
     or new.kind is distinct from old.kind or new.contact_id is distinct from old.contact_id
     or new.amount is distinct from old.amount or new.proposal_revision is distinct from old.proposal_revision
     or new.id is distinct from old.id then raise exception 'immutable order identity, amount, scope or credit'; end if;
  if old.status='canceled' then raise exception 'canceled order is terminal'; end if;
  if old.signed_checkout_attempt_at is not null and new.signed_checkout_attempt_at is distinct from old.signed_checkout_attempt_at then
    raise exception 'checkout attempt is immutable';
  end if;
  if new.status='canceled' then
   if not public.spry_unattempted_implementation(old.id) or new.stripe_session is not null
     or new.stripe_payment_intent is not null or new.signed_checkout_attempt_at is not null or new.paid_at is not null then
      raise exception 'attempted order requires provider reconciliation';
   end if;
   return new;
  end if;
  if new.kind<>'implementation' or not ((new.status='paid' and old.status is distinct from 'paid')
     or (new.stripe_session is not null and new.stripe_session is distinct from old.stripe_session)
     or (new.signed_checkout_attempt_at is not null and old.signed_checkout_attempt_at is null)) then return new; end if;
 elsif new.kind<>'implementation' then
  perform 1 from public.spry_contacts where id=new.contact_id for update;
  if exists(select 1 from public.spry_orders where contact_id=new.contact_id and kind='implementation' and amount=1000000 and status in ('pending','paid')) then raise exception 'direct order requires concierge review'; end if;
  if new.blueprint_credit_order_id is not null or new.status='canceled' then raise exception 'invalid credit order'; end if;
  return new;
 else
  if new.status<>'pending' or new.stripe_session is not null or new.stripe_payment_intent is not null
    or new.signed_checkout_attempt_at is not null or new.paid_at is not null then raise exception 'implementation must begin pending'; end if;
  perform 1 from public.spry_contacts where id=new.contact_id for update;
  if exists(select 1 from public.spry_orders where contact_id=new.contact_id and kind='implementation' and status<>'canceled') then
    raise exception 'prior implementation requires credit reconciliation';
  end if;
  if new.amount=1000000 then
   if new.blueprint_credit_order_id is not null or not exists(select 1 from public.spry_direct_transformations d join public.spry_contacts c on c.id=d.contact_id join auth.users u on u.id=d.owner_id where d.contact_id=new.contact_id and d.approved_at is not null and d.revision=new.proposal_revision and c.client_id is null and lower(u.email)=c.email and u.email_confirmed_at is not null) or exists(select 1 from public.spry_orders where contact_id=new.contact_id) then raise exception 'independent approved scope required'; end if;
   return new;
  end if;
  select * into credit from public.spry_orders where contact_id=new.contact_id and kind='assessment' and status='paid' and amount=150000 for update;
  if not found then raise exception 'eligible paid Blueprint required'; end if;
  if new.blueprint_credit_order_id is not null and new.blueprint_credit_order_id<>credit.id then raise exception 'credit mismatch'; end if;
  new.blueprint_credit_order_id:=credit.id;
 end if;
 if new.amount=1000000 then
  if new.blueprint_credit_order_id is not null or not public.spry_implementation_signature_ready(new.id) then raise exception 'direct signature or credit mismatch'; end if;
  return new;
 end if;
 if new.amount<>850000 then raise exception 'invalid discounted balance'; end if;
 select * into credit from public.spry_orders where id=new.blueprint_credit_order_id and contact_id=new.contact_id and kind='assessment' and status='paid' and amount=150000 for update;
 if not found then raise exception 'credit no longer eligible'; end if;
 if exists(select 1 from public.spry_financial_observations f where f.order_id=credit.id and
   (f.collected_cents-f.refunded_cents<credit.amount or f.dispute_state not in ('none','won'))) then
    raise exception 'credit refund or dispute requires reconciliation';
 end if;
 return new;
end $$;


create or replace function public.spry_apply_payment(p_order uuid,p_session text,p_amount integer,p_email text) returns uuid language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; c public.spry_contacts%rowtype; wid uuid; d public.spry_direct_transformations%rowtype; begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.amount<>p_amount or o.status not in ('pending','paid') or (o.stripe_session is not null and o.stripe_session<>p_session) then raise exception 'payment mismatch'; end if;
 select * into c from public.spry_contacts where id=o.contact_id for update;
 if c.email<>lower(btrim(p_email)) then raise exception 'email mismatch'; end if;
 if o.status='paid' then return c.client_id; end if;
 wid:=c.client_id;
 if o.kind='assessment' then
  if wid is null then insert into public.spry_clients(name,service_tier,phase) values(c.name,'assessment','Assessment') returning id into wid; end if;
  insert into public.spry_assessments(client_id) values(wid) on conflict do nothing;
  update public.spry_contacts set client_id=wid,stage='assessment_paid',updated_at=now() where id=c.id;
 elsif o.kind='implementation' and o.amount=1000000 then
  if wid is not null or o.blueprint_credit_order_id is not null or o.signed_checkout_attempt_at is null or not public.spry_implementation_signature_ready(o.id) or p_session !~ '^cs_live_[A-Za-z0-9]+$' then raise exception 'direct payment mismatch'; end if;
  select * into d from public.spry_direct_transformations where contact_id=c.id and approved_at is not null and revision=o.proposal_revision;
  if not found then raise exception 'direct scope missing'; end if;
  insert into public.spry_clients(name,service_tier,phase,objectives,scope,next_step) values(c.name,'implementation','Implementation',coalesce(d.intake->>'goals',''),d.scope::text,'Coordinate kickoff with your SPRY concierge.') returning id into wid;
  insert into public.spry_memberships(client_id,user_id) values(wid,d.owner_id);
  update public.spry_contacts set client_id=wid,stage='implementation',updated_at=now() where id=c.id;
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

commit;
