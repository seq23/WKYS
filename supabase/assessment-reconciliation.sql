-- Apply after assessment-notification-payload.sql. No replay or spend release.
begin;
create table public.spry_assessment_notice_reconciliation (
 id uuid primary key default gen_random_uuid(),
 notice_id uuid not null references public.spry_wl_notifications(id),
 actor uuid not null references auth.users(id),
 outcome text not null check(outcome in ('uncertain','resolved')),
 note text not null check(length(note) between 5 and 1000),
 receipt text, queue_state text not null, attempts integer not null,
 created_at timestamptz not null default clock_timestamp()
);
create table public.spry_assessment_cost_observations (
 id uuid primary key default gen_random_uuid(),
 actor uuid not null references auth.users(id),
 provider text not null check(provider in ('openai','brave','firecrawl')),
 project_ref text not null check(length(project_ref) between 1 and 120),
 model text not null check(length(model) between 1 and 120),
 period_start date not null, period_end date not null check(period_end>period_start),
 currency text not null check(currency ~ '^[A-Z]{3}$'),
 amount_minor bigint not null check(amount_minor between -1000000000000 and 1000000000000),
 source_ref text not null check(length(source_ref) between 1 and 200),
 source_sha256 text not null check(source_sha256 ~ '^[0-9a-f]{64}$'),
 line_ref text not null check(length(line_ref) between 1 and 120),
 created_at timestamptz not null default clock_timestamp(),
 unique(provider,project_ref,source_sha256,line_ref)
);
alter table public.spry_assessment_notice_reconciliation enable row level security;
alter table public.spry_assessment_cost_observations enable row level security;
revoke all on public.spry_assessment_notice_reconciliation,public.spry_assessment_cost_observations from public,anon,authenticated,service_role;
grant select,insert on public.spry_assessment_notice_reconciliation,public.spry_assessment_cost_observations to service_role;
create function public.spry_ack_assessment_notice(p_id uuid,p_actor uuid,p_outcome text,p_note text,p_attempts integer,p_state text) returns uuid
language plpgsql security invoker set search_path='' as $$
declare n public.spry_wl_notifications%rowtype; result uuid;
begin
 if not exists(select 1 from public.spry_founders where user_id=p_actor) then return null; end if;
 select * into n from public.spry_wl_notifications where id=p_id for update;
 if not found or n.category<>'assessment_exception' or n.state not in ('failed','sent','suppressed') or n.state is distinct from p_state or n.attempts is distinct from p_attempts then return null; end if;
 if exists(select 1 from public.spry_assessment_notice_reconciliation where notice_id=p_id and outcome='resolved') then return null; end if;
 insert into public.spry_assessment_notice_reconciliation(notice_id,actor,outcome,note,receipt,queue_state,attempts)
 values(n.id,p_actor,p_outcome,p_note,n.receipt,n.state,n.attempts) returning id into result;
 return result;
end $$;
revoke all on function public.spry_ack_assessment_notice(uuid,uuid,text,text,integer,text) from public,anon,authenticated;
grant execute on function public.spry_ack_assessment_notice(uuid,uuid,text,text,integer,text) to service_role;
create function public.spry_assessment_reconciliation_allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select auth.jwt()->>'aal')='aal2',false) and exists(select 1 from public.spry_founders where user_id=(select auth.uid()))
$$;
revoke all on function public.spry_assessment_reconciliation_allowed() from public,anon,authenticated;
grant execute on function public.spry_assessment_reconciliation_allowed() to authenticated;
commit;
