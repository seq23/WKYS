-- Apply after commercial-autonomy-signwell.sql. No live provider calls or automatic enablement.
begin;
-- Reconcile previous unsigned live sessions before deploying a stricter gate.
lock table public.spry_orders in share row exclusive mode;
do $$ begin
 if exists(select 1 from public.spry_orders where kind='implementation' and status='pending' and stripe_session is not null) then
  raise exception 'RECONCILE_PENDING_IMPLEMENTATION_CHECKOUTS_BEFORE_MIGRATION';
 end if;
end $$;
alter table public.spry_external_signatures add column acceptance_id uuid unique references public.spry_agreement_acceptances(id),add column source_sha256 text,add column verification_claimed_at timestamptz;
alter table public.spry_external_signatures add constraint spry_signature_source_check check ((acceptance_id is null and source_sha256 is null) or (acceptance_id is not null and kind='implementation' and source_sha256 ~ '^[a-f0-9]{64}$'));
alter table public.spry_orders add column signed_checkout_attempt_at timestamptz;
-- A single serialized reservation before any billable provider request; ambiguous requests count toward budget.
create function public.spry_reserve_implementation_signature(p_order uuid,p_acceptance uuid,p_hash text,p_actor uuid,p_limit integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; a public.spry_agreement_acceptances%rowtype; s public.spry_external_signatures%rowtype; begin
 if p_limit is null or p_limit not between 1 and 20 or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'invalid signing budget or hash'; end if;
 perform pg_advisory_xact_lock(73945161);
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.kind<>'implementation' or o.status<>'pending' or o.amount<>850000 or o.stripe_session is not null then raise exception 'invalid implementation order'; end if;
 select * into a from public.spry_agreement_acceptances where id=p_acceptance and order_id=o.id and contact_id=o.contact_id and actor=p_actor;
 if not found then raise exception 'missing exact agreement'; end if;
 if not exists(select 1 from public.spry_contacts c join public.spry_clients w on w.id=c.client_id join public.spry_assessments q on q.client_id=w.id join public.spry_memberships m on m.client_id=w.id and m.user_id=p_actor where c.id=o.contact_id and c.email=a.signer_email and w.service_tier='assessment' and q.status='published' and q.proposal_approved and q.revision=o.proposal_revision and q.proposal=a.proposal_snapshot) then raise exception 'scope or owner mismatch'; end if;
 if not exists(select 1 from public.spry_orders x where x.contact_id=o.contact_id and x.kind='assessment' and x.status='paid' and x.amount=150000) then raise exception 'assessment credit unavailable'; end if;
 select * into s from public.spry_external_signatures where order_id=o.id;
 if found then return to_jsonb(s)||jsonb_build_object('claimed',false); end if;
 if (select count(*) from public.spry_external_signatures where created_at>now()-interval '24 hours')>=p_limit then raise exception 'SIGNATURE_BUDGET_EXHAUSTED'; end if;
 insert into public.spry_external_signatures(order_id,contact_id,kind,template_id,signer_name,signer_email,state,created_by,acceptance_id,source_sha256) values(o.id,o.contact_id,'implementation',a.template_id,a.signer_name,a.signer_email,'creating',p_actor,a.id,p_hash) returning * into s;
 return to_jsonb(s)||jsonb_build_object('claimed',true);
end $$;
create function public.spry_claim_signature_verification(p_id uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.spry_external_signatures set verification_claimed_at=now() where id=p_id and acceptance_id is not null and state='sent' and (verification_claimed_at is null or verification_claimed_at<now()-interval '30 seconds');
 return found;
end $$;
-- This is the authoritative gate, not a browser redirect or client-supplied status.
create function public.spry_implementation_signature_ready(p_order uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id join public.spry_assessments a on a.client_id=c.client_id join public.spry_agreement_acceptances x on x.order_id=o.id and x.contact_id=c.id join public.spry_agreement_templates t on t.id=x.template_id and t.kind='implementation' join public.spry_external_signatures s on s.order_id=o.id and s.contact_id=c.id and s.acceptance_id=x.id and s.template_id=t.id
 where o.id=p_order and o.kind='implementation' and o.amount=850000 and s.kind='implementation' and a.status='published' and a.proposal_approved and a.revision=o.proposal_revision and a.proposal=x.proposal_snapshot and x.signer_email=c.email and s.signer_email=x.signer_email and s.signer_name=x.signer_name and s.state='completed' and s.provider_document_id is not null and s.verified_at is not null and s.source_sha256 ~ '^[a-f0-9]{64}$' and s.archive_sha256 ~ '^[a-f0-9]{64}$' and s.archive_path='signwell/'||s.id::text||'/'||s.provider_document_id::text||'.pdf' and s.archive_bytes between 100 and 20000000 and s.provider_snapshot->'test_mode'='false'::jsonb and s.provider_snapshot->>'id'=s.provider_document_id::text and lower(s.provider_snapshot->>'status')='completed' and s.provider_snapshot->'metadata'->>'wkys_order'=o.id::text and s.provider_snapshot->'metadata'->>'wkys_acceptance'=x.id::text and s.provider_snapshot->'metadata'->>'wkys_source_sha256'=s.source_sha256 and exists(select 1 from public.spry_orders p where p.contact_id=o.contact_id and p.kind='assessment' and p.status='paid' and p.amount=150000));
$$;
-- Start Stripe's idempotency window only AFTER signing. Do not expire an order because the signature took days.
create function public.spry_prepare_signed_checkout(p_order uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.status<>'pending' or not public.spry_implementation_signature_ready(o.id) then raise exception 'signature required'; end if;
 if not exists(select 1 from public.spry_contacts c join public.spry_clients w on w.id=c.client_id where c.id=o.contact_id and w.service_tier='assessment') then raise exception 'inactive assessment'; end if;
 if o.signed_checkout_attempt_at is null then update public.spry_orders set signed_checkout_attempt_at=now() where id=o.id returning * into o; end if;
 return to_jsonb(o);
end $$;
-- Guard both direct service updates and the existing atomic Stripe payment function.
create function public.spry_guard_signed_implementation() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.kind='implementation' and ((new.status='paid' and old.status is distinct from 'paid') or (new.stripe_session is not null and new.stripe_session is distinct from old.stripe_session)) then
  if new.signed_checkout_attempt_at is null or not public.spry_implementation_signature_ready(new.id) then raise exception 'verified live implementation signature required'; end if;
 end if;
 return new;
end $$;
create trigger spry_signed_implementation_guard before update of status,stripe_session on public.spry_orders for each row execute function public.spry_guard_signed_implementation();
revoke all on function public.spry_reserve_implementation_signature(uuid,uuid,text,uuid,integer),public.spry_claim_signature_verification(uuid),public.spry_implementation_signature_ready(uuid),public.spry_prepare_signed_checkout(uuid),public.spry_guard_signed_implementation() from public,anon,authenticated;
grant execute on function public.spry_reserve_implementation_signature(uuid,uuid,text,uuid,integer),public.spry_claim_signature_verification(uuid),public.spry_implementation_signature_ready(uuid),public.spry_prepare_signed_checkout(uuid),public.spry_guard_signed_implementation() to service_role;
commit;
