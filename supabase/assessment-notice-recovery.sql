-- Explicit replacement only; never reset or resend the original queue row.
begin;
create table public.spry_assessment_notice_replacements (
 original_id uuid primary key references public.spry_wl_notifications(id),
 replacement_id uuid not null unique references public.spry_wl_notifications(id),
 request_id uuid not null unique,
 actor uuid not null references auth.users(id),
 evidence text not null check(length(evidence) between 20 and 1000),
 created_at timestamptz not null default clock_timestamp()
);
alter table public.spry_assessment_notice_replacements enable row level security;
revoke all on public.spry_assessment_notice_replacements from public,anon,authenticated,service_role;
grant select,insert on public.spry_assessment_notice_replacements to service_role;
create function public.spry_replace_assessment_notice(p_id uuid,p_request uuid,p_actor uuid,p_attempts integer,p_evidence text) returns uuid
language plpgsql security definer set search_path='' as $$
declare n public.spry_wl_notifications%rowtype; prior public.spry_assessment_notice_replacements%rowtype; replacement uuid; body text;
begin
 if not exists(select 1 from public.spry_founders where user_id=p_actor) or p_request is null or p_evidence is null or length(trim(p_evidence)) not between 20 and 1000 then return null; end if;
 select * into n from public.spry_wl_notifications where id=p_id for update;
 if not found or n.category<>'assessment_exception' then return null; end if;
 select * into prior from public.spry_assessment_notice_replacements where original_id=p_id;
 if found then
  if prior.request_id=p_request and prior.actor=p_actor and prior.evidence=trim(p_evidence) then return prior.replacement_id; end if;
  return null;
 end if;
 if n.state<>'failed' or n.lease is not null or n.receipt is not null or n.attempts is distinct from p_attempts then return null; end if;
 if exists(select 1 from public.spry_assessment_notice_replacements where replacement_id=p_id) then return null; end if;
 if exists(select 1 from public.spry_assessment_notice_reconciliation where notice_id=p_id and outcome='resolved') then return null; end if;
 select payload into body from public.spry_assessment_notice_payloads where notice_id=p_id;
 if not found then return null; end if;
 insert into public.spry_wl_notifications(event_key,category,target) values('assessment-replacement-'||p_id::text,n.category,n.target) returning id into replacement;
 insert into public.spry_assessment_notice_payloads(notice_id,payload) values(replacement,body);
 insert into public.spry_assessment_notice_replacements(original_id,replacement_id,request_id,actor,evidence) values(p_id,replacement,p_request,p_actor,trim(p_evidence));
 insert into public.spry_assessment_notice_reconciliation(notice_id,actor,outcome,note,receipt,queue_state,attempts) values(p_id,p_actor,'resolved','Explicit replacement authorized: '||left(trim(p_evidence),960),n.receipt,n.state,n.attempts);
 return replacement;
end $$;
revoke all on function public.spry_replace_assessment_notice(uuid,uuid,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.spry_replace_assessment_notice(uuid,uuid,uuid,integer,text) to service_role;
commit;
