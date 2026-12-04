-- Extend shared signing reservation only; existing payment gates remain closed.
begin;
create or replace function public.spry_reserve_implementation_signature(p_order uuid,p_acceptance uuid,p_hash text,p_actor uuid,p_limit integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; a public.spry_agreement_acceptances%rowtype; s public.spry_external_signatures%rowtype; begin
 if p_limit is null or p_limit not between 1 and 20 or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'invalid signing budget or hash'; end if;
 perform pg_advisory_xact_lock(73945161);
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.kind<>'implementation' or o.status<>'pending' or o.amount not in (850000,1000000) or o.stripe_session is not null then raise exception 'invalid implementation order'; end if;
 select * into a from public.spry_agreement_acceptances where id=p_acceptance and order_id=o.id and contact_id=o.contact_id and actor=p_actor;
 if not found then raise exception 'missing exact agreement'; end if;
 if o.amount=1000000 then
  if o.blueprint_credit_order_id is not null or not exists(select 1 from public.spry_direct_transformations d join public.spry_contacts c on c.id=d.contact_id where d.contact_id=o.contact_id and d.owner_id=p_actor and d.approved_at is not null and d.revision=o.proposal_revision and d.scope::text=a.proposal_snapshot and c.client_id is null and c.email=a.signer_email) then raise exception 'direct scope or owner mismatch'; end if;
 else
 if not exists(select 1 from public.spry_contacts c join public.spry_clients w on w.id=c.client_id join public.spry_assessments q on q.client_id=w.id join public.spry_memberships m on m.client_id=w.id and m.user_id=p_actor where c.id=o.contact_id and c.email=a.signer_email and w.service_tier='assessment' and q.status='published' and q.proposal_approved and q.revision=o.proposal_revision and q.proposal=a.proposal_snapshot) then raise exception 'scope or owner mismatch'; end if;
 if not exists(select 1 from public.spry_orders x where x.id=o.blueprint_credit_order_id and x.contact_id=o.contact_id and x.kind='assessment' and x.status='paid' and x.amount=150000 and not exists(select 1 from public.spry_financial_observations f where f.order_id=x.id and (f.collected_cents-f.refunded_cents<x.amount or f.dispute_state not in ('none','won')))) then raise exception 'assessment credit unavailable'; end if;
 end if;
 select * into s from public.spry_external_signatures where order_id=o.id;
 if found then if s.acceptance_id is distinct from p_acceptance or s.source_sha256 is distinct from p_hash then raise exception 'signature binding mismatch'; end if; return to_jsonb(s)||jsonb_build_object('claimed',false); end if;
 if (select count(*) from public.spry_external_signatures where created_at>now()-interval '24 hours')>=p_limit then raise exception 'SIGNATURE_BUDGET_EXHAUSTED'; end if;
 insert into public.spry_external_signatures(order_id,contact_id,kind,template_id,signer_name,signer_email,state,created_by,acceptance_id,source_sha256) values(o.id,o.contact_id,'implementation',a.template_id,a.signer_name,a.signer_email,'creating',p_actor,a.id,p_hash) returning * into s;
 return to_jsonb(s)||jsonb_build_object('claimed',true);
end $$;

commit;
