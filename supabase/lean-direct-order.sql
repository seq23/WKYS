-- Independent full-price order and acceptance only. Existing checkout guard remains closed.
begin;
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
 if new.amount<>850000 then raise exception 'invalid discounted balance'; end if;
 select * into credit from public.spry_orders where id=new.blueprint_credit_order_id and contact_id=new.contact_id and kind='assessment' and status='paid' and amount=150000 for update;
 if not found then raise exception 'credit no longer eligible'; end if;
 if exists(select 1 from public.spry_financial_observations f where f.order_id=credit.id and
   (f.collected_cents-f.refunded_cents<credit.amount or f.dispute_state not in ('none','won'))) then
    raise exception 'credit refund or dispute requires reconciliation';
 end if;
 return new;
end $$;

create or replace function public.spry_accept_agreement(p_order uuid,p_template uuid,p_actor uuid,p_signer text,p_email text,p_proposal text) returns boolean language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; t public.spry_agreement_templates%rowtype; c public.spry_contacts%rowtype; existing public.spry_agreement_acceptances%rowtype; begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.status<>'pending' then raise exception 'order unavailable'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('spry_agreement:'||o.kind,0));
 select * into t from public.spry_agreement_templates where id=p_template and kind=o.kind;
 if not found or t.body_hash is distinct from pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(t.body,'UTF8')),'hex') or t.body ~ '\{\{|\}\}' then raise exception 'agreement unavailable or invalid'; end if;
 select * into c from public.spry_contacts where id=o.contact_id;
 if c.email<>lower(btrim(p_email)) or length(btrim(p_signer)) not between 1 and 120 then raise exception 'signer mismatch'; end if;
 select * into existing from public.spry_agreement_acceptances where order_id=p_order;
 if found then return existing.template_id=p_template and existing.signer_email=c.email and existing.proposal_snapshot=p_proposal; end if;
 if t.counsel_reference is null or length(btrim(t.counsel_reference)) not between 8 and 200 then raise exception 'counsel approval reference required'; end if;
 if exists(select 1 from public.spry_agreement_templates where kind=o.kind and version>t.version) then raise exception 'agreement changed'; end if;
 if o.kind='implementation' and o.amount=1000000 then
 if not exists(select 1 from public.spry_direct_transformations d join auth.users u on u.id=d.owner_id where d.contact_id=c.id and d.owner_id=p_actor and d.approved_at is not null and d.revision=o.proposal_revision and d.scope::text=p_proposal and lower(u.email)=c.email and u.email_confirmed_at is not null and o.blueprint_credit_order_id is null and c.client_id is null) then raise exception 'direct scope or owner mismatch'; end if;
 elsif o.kind='implementation' and not exists(select 1 from public.spry_assessments q join public.spry_memberships m on m.client_id=q.client_id where q.client_id=c.client_id and q.status='published' and q.proposal_approved and q.revision=o.proposal_revision and q.proposal=p_proposal and m.user_id=p_actor) then raise exception 'proposal or owner mismatch'; end if;
 insert into public.spry_agreement_acceptances(order_id,template_id,contact_id,actor,signer_name,signer_email,proposal_snapshot) values(o.id,t.id,c.id,p_actor,btrim(p_signer),c.email,p_proposal);
 return true;
end $$;

-- Freeze the approved source against accidental service-side edits or deletion.
create function public.spry_freeze_direct_scope() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.approved_at is not null then raise exception 'approved direct scope is immutable'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
create trigger spry_freeze_direct_scope before update or delete on public.spry_direct_transformations for each row execute function public.spry_freeze_direct_scope();
revoke all on function public.spry_freeze_direct_scope() from public,anon,authenticated;
grant execute on function public.spry_freeze_direct_scope() to service_role;
create function public.spry_authorize_direct_order(p_user uuid,p_email text,p_revision integer,p_template uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare c public.spry_contacts%rowtype; d public.spry_direct_transformations%rowtype; o public.spry_orders%rowtype;
begin
 if p_revision is null or p_revision<1 or not exists(select 1 from auth.users where id=p_user and lower(email)=p_email and email_confirmed_at is not null) then raise exception 'verified owner required'; end if;
 select * into c from public.spry_contacts where email=p_email for update;
 if not found or c.client_id is not null then raise exception 'independent contact required'; end if;
 select * into d from public.spry_direct_transformations where contact_id=c.id for update;
 if not found or d.owner_id<>p_user or d.approved_at is null or d.revision<>p_revision then raise exception 'approved scope required'; end if;
 select * into o from public.spry_orders where contact_id=c.id and kind='implementation' and status='pending';
 if not found then
  insert into public.spry_orders(contact_id,kind,amount,proposal_revision) values(c.id,'implementation',1000000,d.revision) returning * into o;
  insert into public.spry_funnel_audit(actor,action,target) values(p_user,'direct_transformation_order_authorized',o.id);
 end if;
 if o.amount<>1000000 or o.proposal_revision<>d.revision or o.blueprint_credit_order_id is not null then raise exception 'order mismatch'; end if;
 if not public.spry_accept_agreement(o.id,p_template,p_user,c.name,c.email,d.scope::text) then raise exception 'agreement mismatch'; end if;
 return o.id;
end $$;
revoke all on function public.spry_authorize_direct_order(uuid,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.spry_authorize_direct_order(uuid,text,integer,uuid) to service_role;
commit;
