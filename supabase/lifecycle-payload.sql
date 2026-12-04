-- Additive migration. Payloads contain recipient data; service role only.
begin;
alter table public.spry_lifecycle_jobs add column attempts integer not null default 0 check(attempts>=0);
-- Historical nonqueued jobs may have dispatched; never treat them as fresh.
update public.spry_lifecycle_jobs set attempts=1 where state<>'queued';
create or replace function public.spry_lifecycle_claim() returns setof public.spry_lifecycle_jobs language plpgsql security invoker set search_path='' as $$ begin
 perform pg_advisory_xact_lock(73945102);
 update public.spry_lifecycle_jobs set state='failed',error_code='LEASE_EXPIRED_REVIEW',lease_id=null,lease_until=null,updated_at=now() where state='running' and lease_until<now();
 if not exists(select 1 from public.spry_launch_settings where id and campaigns_enabled) or not exists(select 1 from public.spry_automation_settings where id and not paused and email_enabled) then return; end if;
 insert into public.spry_lifecycle_jobs(contact_id,kind,dedupe_key,due_at) select contact_id,kind,dedupe_key,due_at from public.spry_lifecycle_eligible on conflict(dedupe_key) do nothing;
 update public.spry_lifecycle_jobs j set state='skipped',updated_at=now() where j.state='queued' and not exists(select 1 from public.spry_lifecycle_eligible e where e.dedupe_key=j.dedupe_key);
 if (select count(*) from public.spry_lifecycle_jobs where state in ('running','done') and updated_at>now()-interval '1 day')+(select count(*) from public.spry_marketing_jobs where state in ('running','done') and updated_at>now()-interval '1 day')>=50 then return; end if;
 return query with candidate as (select j.id from public.spry_lifecycle_jobs j join public.spry_campaign_templates t on t.kind=j.kind where j.state='queued' and j.due_at<=now() and j.attempts=0 and t.enabled and (not t.marketing or exists(select 1 from public.spry_commercial_settings where id and marketing_enabled and length(btrim(mailing_address))>=10)) and (not t.marketing or (not exists(select 1 from public.spry_lifecycle_jobs p where p.contact_id=j.contact_id and p.state in ('running','done') and p.updated_at>now()-interval '1 day') and not exists(select 1 from public.spry_marketing_jobs p where p.contact_id=j.contact_id and p.state in ('running','done') and p.updated_at>now()-interval '1 day'))) order by j.due_at,j.id for update of j skip locked limit 1) update public.spry_lifecycle_jobs j set state='running',attempts=j.attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',updated_at=now() from candidate where j.id=candidate.id returning j.*;
end $$;
create table public.spry_lifecycle_payloads (
 job_id uuid primary key references public.spry_lifecycle_jobs(id),
 payload text not null check(octet_length(payload) between 1 and 24000),
 bound_at timestamptz not null default clock_timestamp()
);
alter table public.spry_lifecycle_payloads enable row level security;
revoke all on public.spry_lifecycle_payloads from public,anon,authenticated,service_role;
grant select,insert on public.spry_lifecycle_payloads to service_role;
create function public.spry_bind_lifecycle_payload(p_id uuid,p_lease uuid,p_payload text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare j public.spry_lifecycle_jobs%rowtype;
begin
 if p_lease is null or p_payload is null or octet_length(p_payload) not between 1 and 24000 then return false; end if;
 select * into j from public.spry_lifecycle_jobs where id=p_id for update;
 if not found or j.state<>'running' or j.lease_id is distinct from p_lease or j.lease_until is null or j.lease_until<=clock_timestamp() or j.attempts<>1 then return false; end if;
 if not exists(select 1 from public.spry_lifecycle_eligible e where e.dedupe_key=j.dedupe_key) then return false; end if;
 if not exists(select 1 from public.spry_campaign_templates t where t.kind=j.kind and t.enabled and (not t.marketing or (exists(select 1 from public.spry_commercial_settings s where s.id and s.marketing_enabled and length(btrim(s.mailing_address))>=10) and exists(select 1 from public.spry_marketing_preferences p where p.contact_id=j.contact_id and p.confirmed_at is not null and p.unsubscribed_at is null and p.suppressed_at is null)))) then return false; end if;
 if not exists(select 1 from public.spry_launch_settings s where s.id and s.campaigns_enabled) then return false; end if;
 if not exists(select 1 from public.spry_automation_settings s where s.id and not s.paused and s.email_enabled) then return false; end if;
 insert into public.spry_lifecycle_payloads(job_id,payload) values(p_id,p_payload) on conflict(job_id) do nothing;
 return found;
end $$;
revoke all on function public.spry_bind_lifecycle_payload(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.spry_bind_lifecycle_payload(uuid,uuid,text) to service_role;
commit;
