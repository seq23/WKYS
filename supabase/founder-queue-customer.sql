-- WKYS (her words 20 Dec 2026): the founder's client list down the left of the founder page shows each customer's name and
-- email, not only the workspace name, so she can tell who's who before clicking. Founder-only read (service role) over
-- spry_revision_customer (revision-request-customer.sql). Additive: one new read function. Re-runnable.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
create or replace function public.spry_founder_queue_customers(p_clients uuid[]) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(x.id::text,public.spry_revision_customer(x.id)),'{}'::jsonb)
 from (select distinct unnest(p_clients[1:500]) as id) x where x.id is not null
$$;
revoke all on function public.spry_founder_queue_customers(uuid[]) from public,anon,authenticated;
grant execute on function public.spry_founder_queue_customers(uuid[]) to service_role;
insert into public.spry_schema_version(migration) values('founder-queue-customer') on conflict do nothing;
commit;
