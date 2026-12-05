begin;
create table public.spry_payment_hold_reviews (
 request_id uuid primary key,
 event_id text not null references public.spry_payment_exceptions(event_id),
 actor uuid not null,
 outcome text not null check(outcome in ('reviewed','escalated','provider_evidence_recorded')),
 note text not null check(length(btrim(note)) between 20 and 1000),
 created_at timestamptz not null default now()
);
alter table public.spry_payment_hold_reviews enable row level security;
revoke all on public.spry_payment_hold_reviews from public,anon,authenticated,service_role;
grant select on public.spry_payment_hold_reviews to service_role;
create function public.spry_record_payment_hold_review(p_request uuid,p_event text,p_expected integer,p_outcome text,p_note text)
returns uuid language plpgsql security definer set search_path='' as $$
declare prior public.spry_payment_hold_reviews%rowtype; actor_id uuid:=auth.uid();
begin
 if public.spry_assessment_reconciliation_allowed() is distinct from true then raise exception 'unavailable'; end if;
 if p_request is null or p_expected is null or p_expected<0 or p_outcome is null or p_outcome not in ('reviewed','escalated','provider_evidence_recorded') or p_note is null or length(btrim(p_note)) not between 20 and 1000 then raise exception 'invalid review'; end if;
 perform 1 from public.spry_payment_exceptions where event_id=p_event and event_type='checkout.rotation_paid_hold' for update;
 if not found then raise exception 'hold unavailable'; end if;
 select * into prior from public.spry_payment_hold_reviews where request_id=p_request;
 if found then
  if prior.event_id=p_event and prior.actor=actor_id and prior.outcome=p_outcome and prior.note=btrim(p_note) then return p_request; end if;
  raise exception 'conflicting request';
 end if;
 if (select count(*) from public.spry_payment_hold_reviews where event_id=p_event)<>p_expected then raise exception 'stale review'; end if;
 insert into public.spry_payment_hold_reviews(request_id,event_id,actor,outcome,note) values(p_request,p_event,actor_id,p_outcome,btrim(p_note));
 return p_request;
end $$;
revoke all on function public.spry_record_payment_hold_review(uuid,text,integer,text,text) from public,anon,service_role;
grant execute on function public.spry_record_payment_hold_review(uuid,text,integer,text,text) to authenticated;
commit;
