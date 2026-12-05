begin;
create table if not exists public.spry_diagnostic_privacy_dispositions (
 request_id uuid primary key,
 client_id uuid not null,
 user_id uuid not null,
 actor uuid not null,
 outcome text not null check(outcome in ('reviewed','escalated')),
 note text not null check(length(trim(note)) between 20 and 1000),
 created_at timestamptz not null default now(),
 foreign key(client_id,user_id) references public.spry_diagnostic_privacy_requests(client_id,user_id)
);
alter table public.spry_diagnostic_privacy_dispositions enable row level security;
revoke all on public.spry_diagnostic_privacy_dispositions from public,anon,authenticated,service_role;
grant select on public.spry_diagnostic_privacy_requests,public.spry_diagnostic_privacy_dispositions to service_role;
create or replace function public.spry_record_privacy_disposition(p_request uuid,p_client uuid,p_user uuid,p_expected integer,p_outcome text,p_note text)
returns uuid language plpgsql security definer set search_path='' as $$
declare prior public.spry_diagnostic_privacy_dispositions%rowtype; actor_id uuid:=auth.uid();
begin
 if public.spry_assessment_reconciliation_allowed() is distinct from true then raise exception 'unavailable'; end if;
 if p_outcome not in ('reviewed','escalated') or length(trim(p_note)) not between 20 and 1000 then raise exception 'invalid disposition'; end if;
 perform 1 from public.spry_diagnostic_privacy_requests where client_id=p_client and user_id=p_user for update;
 if not found then raise exception 'unavailable'; end if;
 select * into prior from public.spry_diagnostic_privacy_dispositions where request_id=p_request;
 if found then
 if prior.client_id=p_client and prior.user_id=p_user and prior.actor=actor_id and prior.outcome=p_outcome and prior.note=trim(p_note) then return p_request; end if;
 raise exception 'conflicting request';
 end if;
 if (select count(*) from public.spry_diagnostic_privacy_dispositions where client_id=p_client and user_id=p_user)<>p_expected then raise exception 'stale review'; end if;
 insert into public.spry_diagnostic_privacy_dispositions(request_id,client_id,user_id,actor,outcome,note) values(p_request,p_client,p_user,actor_id,p_outcome,trim(p_note));
 insert into public.spry_funnel_audit(actor,action,target) values(actor_id,'diagnostic_privacy_disposition',p_client);
 return p_request;
end $$;
revoke all on function public.spry_record_privacy_disposition(uuid,uuid,uuid,integer,text,text) from public,anon,service_role;
grant execute on function public.spry_record_privacy_disposition(uuid,uuid,uuid,integer,text,text) to authenticated;
commit;
