-- Additive migration, executed by the existing WKYS activation tooling.
begin;
create table public.spry_assessment_notice_payloads (
 notice_id uuid primary key references public.spry_wl_notifications(id) on delete cascade,
 payload text not null check (octet_length(payload) between 1 and 12000),
 created_at timestamptz not null default clock_timestamp()
);
alter table public.spry_assessment_notice_payloads enable row level security;
revoke all on public.spry_assessment_notice_payloads from public,anon,authenticated,service_role;
grant select,insert on public.spry_assessment_notice_payloads to service_role;
-- Only the current worker may bind a payload. Never create a binding on a
-- legacy retry: an earlier worker may already have submitted a different body.
create function public.spry_bind_assessment_notice_payload(p_id uuid,p_lease uuid,p_payload text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare n public.spry_wl_notifications%rowtype; prior text;
begin
 if p_lease is null or p_payload is null or octet_length(p_payload) not between 1 and 12000 then return false; end if;
 select * into n from public.spry_wl_notifications where id=p_id for update;
 if not found or n.category<>'assessment_exception' or n.state<>'running' or n.lease is distinct from p_lease or n.next_at<=clock_timestamp() then return false; end if;
 select payload into prior from public.spry_assessment_notice_payloads where notice_id=p_id;
 if found then return convert_to(prior,'UTF8')=convert_to(p_payload,'UTF8'); end if;
 if n.attempts<>1 then return false; end if;
 insert into public.spry_assessment_notice_payloads(notice_id,payload) values(p_id,p_payload);
 return true;
end $$;
revoke all on function public.spry_bind_assessment_notice_payload(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.spry_bind_assessment_notice_payload(uuid,uuid,text) to service_role;
-- Reuse the existing signed Resend event ledger for notice reconciliation.
create index spry_email_events_provider_receipt on public.spry_email_events(provider_id,created_at desc);
commit;
