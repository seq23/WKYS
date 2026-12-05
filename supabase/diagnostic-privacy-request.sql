begin;
-- A submitted assessment is an immutable processing record. Withdrawal requests
-- are durable exceptions; this RPC does not pretend to erase a published report.
create table if not exists public.spry_diagnostic_privacy_requests (
 client_id uuid not null references public.spry_clients(id),
 user_id uuid not null,
 requested_at timestamptz not null default now(),
 assessment_revision integer not null,
 assessment_status text not null,
 primary key(client_id,user_id)
);
alter table public.spry_diagnostic_privacy_requests enable row level security;
revoke all on public.spry_diagnostic_privacy_requests from public,anon,authenticated,service_role;
create or replace function public.spry_request_diagnostic_privacy(p_client uuid,p_user uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.spry_assessments%rowtype; receipt public.spry_diagnostic_privacy_requests%rowtype;
begin
 select * into a from public.spry_assessments where client_id=p_client for update;
 if not found or a.status='intake' then raise exception 'unavailable'; end if;
 if not exists(select 1 from public.spry_memberships m join auth.users u on u.id=m.user_id
 where m.client_id=p_client and m.user_id=p_user and u.email_confirmed_at is not null)
 or not exists(select 1 from public.spry_diagnostic_imports i where i.client_id=p_client and i.user_id=p_user)
 then raise exception 'unavailable'; end if;
 insert into public.spry_diagnostic_privacy_requests(client_id,user_id,assessment_revision,assessment_status)
 values(p_client,p_user,a.revision,a.status) on conflict do nothing;
 if found then
 insert into public.spry_funnel_audit(actor,action,target) values(p_user,'diagnostic_privacy_request',p_client);
 end if;
 select * into strict receipt from public.spry_diagnostic_privacy_requests where client_id=p_client and user_id=p_user;
 return jsonb_build_object('requested_at',receipt.requested_at,'status','recorded_for_review');
end $$;
revoke all on function public.spry_request_diagnostic_privacy(uuid,uuid) from public,anon,authenticated;
grant execute on function public.spry_request_diagnostic_privacy(uuid,uuid) to service_role;
commit;
