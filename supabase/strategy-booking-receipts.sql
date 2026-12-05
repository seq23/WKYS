begin;
create table public.spry_strategy_booking_receipts (
 client_id uuid not null references public.spry_clients(id),
 publication_at timestamptz not null,
 user_id uuid not null,
 recorded_at timestamptz not null default now(),
 appointment_at timestamptz not null,
 primary key(client_id,publication_at)
);
alter table public.spry_strategy_booking_receipts enable row level security;
revoke all on public.spry_strategy_booking_receipts from public,anon,authenticated,service_role;
create or replace function public.spry_strategy_booking_receipt(p_client uuid,p_user uuid,p_appointment timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.spry_assessments%rowtype; pub public.spry_assessment_publications%rowtype; rec public.spry_strategy_booking_receipts%rowtype;
begin
 select * into a from public.spry_assessments where client_id=p_client for update;
 if not found or a.status<>'published' then raise exception 'unavailable'; end if;
 if not exists(select 1 from public.spry_memberships m join auth.users u on u.id=m.user_id
 join public.spry_contacts c on c.client_id=m.client_id and lower(c.email)=lower(u.email)
 join public.spry_orders o on o.contact_id=c.id and o.kind='assessment' and o.status='paid'
 where m.client_id=p_client and m.user_id=p_user and u.email_confirmed_at is not null)
 then raise exception 'unavailable'; end if;
 select * into strict pub from public.spry_assessment_publications where client_id=p_client;
 if p_appointment is not null then
  if p_appointment<=now() or p_appointment>now()+interval '365 days' then raise exception 'invalid appointment'; end if;
  insert into public.spry_strategy_booking_receipts(client_id,publication_at,user_id,appointment_at)
  values(p_client,pub.published_at,p_user,p_appointment) on conflict do nothing;
 end if;
 select * into rec from public.spry_strategy_booking_receipts where client_id=p_client and publication_at=pub.published_at;
 if not found then return null; end if;
 if p_appointment is not null and rec.appointment_at<>p_appointment then raise exception 'existing receipt requires reconciliation'; end if;
 return jsonb_build_object('appointment_at',rec.appointment_at,'recorded_at',rec.recorded_at,'status','customer_reported_unverified');
end $$;
revoke all on function public.spry_strategy_booking_receipt(uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.spry_strategy_booking_receipt(uuid,uuid,timestamptz) to service_role;
commit;
