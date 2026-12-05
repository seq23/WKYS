begin;
create table public.spry_strategy_calendar_verifications(
 client_id uuid not null,
 publication_at timestamptz not null,
 event_id text not null unique check(length(event_id) between 1 and 1024),
 appointment_at timestamptz not null,
 ends_at timestamptz not null check(ends_at>appointment_at),
 verified_at timestamptz not null default now(),
 primary key(client_id,publication_at),
 foreign key(client_id,publication_at) references public.spry_strategy_booking_receipts(client_id,publication_at)
);
alter table public.spry_strategy_calendar_verifications enable row level security;
revoke all on public.spry_strategy_calendar_verifications from public,anon,authenticated,service_role;
create function public.spry_strategy_calendar_verify(p_client uuid,p_user uuid,p_event text,p_start timestamptz,p_end timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare rec jsonb; pub timestamptz; v public.spry_strategy_calendar_verifications%rowtype;
begin
 rec:=public.spry_strategy_booking_receipt(p_client,p_user,null);
 if rec is null then raise exception 'receipt required'; end if;
 select published_at into strict pub from public.spry_assessment_publications where client_id=p_client;
 if p_start is distinct from (rec->>'appointment_at')::timestamptz or p_start<=now() or p_end<=p_start then raise exception 'appointment mismatch'; end if;
 insert into public.spry_strategy_calendar_verifications(client_id,publication_at,event_id,appointment_at,ends_at)
 values(p_client,pub,p_event,p_start,p_end) on conflict(client_id,publication_at) do nothing;
 select * into strict v from public.spry_strategy_calendar_verifications where client_id=p_client and publication_at=pub;
 if v.event_id<>p_event or v.appointment_at<>p_start or v.ends_at<>p_end then raise exception 'verification changed'; end if;
 return jsonb_build_object('appointment_at',v.appointment_at,'verified_at',v.verified_at,'status','provider_verified_at_observation');
end $$;
revoke all on function public.spry_strategy_calendar_verify(uuid,uuid,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.spry_strategy_calendar_verify(uuid,uuid,text,timestamptz,timestamptz) to service_role;
commit;
