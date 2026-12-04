-- Shared immutable version library. Historical approvals are not rewritten.
begin;
alter table public.spry_agreement_templates drop constraint spry_agreement_templates_kind_check;
alter table public.spry_agreement_templates add constraint spry_agreement_templates_kind_check check(kind in ('website-terms','privacy-policy','ai-consent','assessment','customer-msa','implementation','private-engagement-sow','change-order','customer-acceptance','ownership-transfer','ongoing-support','agency-msa','agency-nda','agency-noncircumvention','agency-ip','agency-dpa','agency-security','agency-work-order','agency-deliverable-acceptance','agency-subcontract','agency-deletion'));
alter table public.spry_agreement_templates add column counsel_reference text;
create function public.spry_validate_agreement_version() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('spry_agreement:'||new.kind,0));
 if new.counsel_reference is null or length(btrim(new.counsel_reference)) not between 8 and 200 or new.body ~ '\{\{|\}\}' or new.body_hash is distinct from pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(new.body,'UTF8')),'hex') then raise exception 'complete counsel-attested agreement required'; end if;
 return new;
end $$;
create trigger spry_validate_agreement_version before insert on public.spry_agreement_templates for each row execute function public.spry_validate_agreement_version();
revoke all on function public.spry_validate_agreement_version() from public,anon,authenticated;
grant execute on function public.spry_validate_agreement_version() to service_role;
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
 if o.kind='implementation' and not exists(select 1 from public.spry_assessments q join public.spry_memberships m on m.client_id=q.client_id where q.client_id=c.client_id and q.status='published' and q.proposal_approved and q.revision=o.proposal_revision and q.proposal=p_proposal and m.user_id=p_actor) then raise exception 'proposal or owner mismatch'; end if;
 insert into public.spry_agreement_acceptances(order_id,template_id,contact_id,actor,signer_name,signer_email,proposal_snapshot) values(o.id,t.id,c.id,p_actor,btrim(p_signer),c.email,p_proposal);
 return true;
end $$;

-- Existing signature reservation and checkout gate use the exact credited order.
create or replace function public.spry_reserve_implementation_signature(p_order uuid,p_acceptance uuid,p_hash text,p_actor uuid,p_limit integer) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; a public.spry_agreement_acceptances%rowtype; s public.spry_external_signatures%rowtype; begin
 if p_limit is null or p_limit not between 1 and 20 or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'invalid signing budget or hash'; end if;
 perform pg_advisory_xact_lock(73945161);
 select * into o from public.spry_orders where id=p_order for update;
 if not found or o.kind<>'implementation' or o.status<>'pending' or o.amount<>850000 or o.stripe_session is not null then raise exception 'invalid implementation order'; end if;
 select * into a from public.spry_agreement_acceptances where id=p_acceptance and order_id=o.id and contact_id=o.contact_id and actor=p_actor;
 if not found then raise exception 'missing exact agreement'; end if;
 if not exists(select 1 from public.spry_contacts c join public.spry_clients w on w.id=c.client_id join public.spry_assessments q on q.client_id=w.id join public.spry_memberships m on m.client_id=w.id and m.user_id=p_actor where c.id=o.contact_id and c.email=a.signer_email and w.service_tier='assessment' and q.status='published' and q.proposal_approved and q.revision=o.proposal_revision and q.proposal=a.proposal_snapshot) then raise exception 'scope or owner mismatch'; end if;
 if not exists(select 1 from public.spry_orders x where x.id=o.blueprint_credit_order_id and x.contact_id=o.contact_id and x.kind='assessment' and x.status='paid' and x.amount=150000 and not exists(select 1 from public.spry_financial_observations f where f.order_id=x.id and (f.collected_cents-f.refunded_cents<x.amount or f.dispute_state not in ('none','won')))) then raise exception 'assessment credit unavailable'; end if;
 select * into s from public.spry_external_signatures where order_id=o.id;
 if found then return to_jsonb(s)||jsonb_build_object('claimed',false); end if;
 if (select count(*) from public.spry_external_signatures where created_at>now()-interval '24 hours')>=p_limit then raise exception 'SIGNATURE_BUDGET_EXHAUSTED'; end if;
 insert into public.spry_external_signatures(order_id,contact_id,kind,template_id,signer_name,signer_email,state,created_by,acceptance_id,source_sha256) values(o.id,o.contact_id,'implementation',a.template_id,a.signer_name,a.signer_email,'creating',p_actor,a.id,p_hash) returning * into s;
 return to_jsonb(s)||jsonb_build_object('claimed',true);
end $$;
create or replace function public.spry_implementation_signature_ready(p_order uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id join public.spry_assessments a on a.client_id=c.client_id join public.spry_agreement_acceptances x on x.order_id=o.id and x.contact_id=c.id join public.spry_agreement_templates t on t.id=x.template_id and t.kind='implementation' join public.spry_external_signatures s on s.order_id=o.id and s.contact_id=c.id and s.acceptance_id=x.id and s.template_id=t.id
 where o.id=p_order and o.kind='implementation' and o.amount=850000 and s.kind='implementation' and a.status='published' and a.proposal_approved and a.revision=o.proposal_revision and a.proposal=x.proposal_snapshot and x.signer_email=c.email and s.signer_email=x.signer_email and s.signer_name=x.signer_name and s.state='completed' and s.provider_document_id is not null and s.verified_at is not null and s.source_sha256 ~ '^[a-f0-9]{64}$' and s.archive_sha256 ~ '^[a-f0-9]{64}$' and s.archive_path='signwell/'||s.id::text||'/'||s.provider_document_id::text||'.pdf' and s.archive_bytes between 100 and 20000000 and s.provider_snapshot->'test_mode'='false'::jsonb and s.provider_snapshot->>'id'=s.provider_document_id::text and lower(s.provider_snapshot->>'status')='completed' and s.provider_snapshot->'metadata'->>'wkys_order'=o.id::text and s.provider_snapshot->'metadata'->>'wkys_acceptance'=x.id::text and s.provider_snapshot->'metadata'->>'wkys_source_sha256'=s.source_sha256 and exists(select 1 from public.spry_orders p where p.id=o.blueprint_credit_order_id and p.contact_id=o.contact_id and p.kind='assessment' and p.status='paid' and p.amount=150000 and not exists(select 1 from public.spry_financial_observations f where f.order_id=p.id and (f.collected_cents-f.refunded_cents<p.amount or f.dispute_state not in ('none','won')))));
$$;

commit;
