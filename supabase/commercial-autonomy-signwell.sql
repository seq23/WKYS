-- Apply after commercial-operations.sql and funnel.sql. Service-only records.
begin;
create table if not exists public.spry_external_signatures (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null unique references public.spry_orders(id),
 contact_id uuid not null references public.spry_contacts(id),
 kind text not null check(kind in ('implementation','private_engagement','agency')),
 template_id uuid not null,
 signer_name text not null, signer_email text not null,
 provider_document_id uuid unique, signing_url text,
 state text not null default 'creating' check(state in ('creating','sent','needs_review','completed','expired','canceled')),
 provider_snapshot jsonb not null default '{}'::jsonb,
 archive_path text, archive_sha256 text, archive_bytes bigint,
 created_by uuid not null, created_at timestamptz not null default now(),verified_at timestamptz,
 check(signing_url is null or signing_url like 'https://www.signwell.com/docs/%')
);
alter table public.spry_external_signatures enable row level security;
revoke all on public.spry_external_signatures from public,anon,authenticated;
grant select,insert,update on public.spry_external_signatures to service_role;
create index if not exists spry_external_signatures_attention on public.spry_external_signatures(state,created_at) where state in ('creating','needs_review','sent');
commit;
