begin;
create table if not exists public.spry_diagnostic_revocations (
 source_event_id uuid primary key references public.spry_contact_events(id),
 revoked_at timestamptz not null default now()
);
alter table public.spry_diagnostic_revocations enable row level security;
revoke all on public.spry_diagnostic_revocations from public,anon,authenticated,service_role;
-- Possession of the private code can cancel an unused code, but cannot read
-- customer records or modify a paid assessment. Serialize on the source row.
create or replace function public.spry_revoke_diagnostic_code(p_source uuid,p_proof_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
declare e public.spry_contact_events%rowtype;
begin
 if p_proof_hash is null or p_proof_hash !~ '^[0-9a-f]{64}$' then return false; end if;
 select * into e from public.spry_contact_events where id=p_source for update;
 if not found or e.kind<>'profile' or e.payload->'diagnostic_reuse'->>'proof_hash' is distinct from p_proof_hash
 or e.payload->'diagnostic_reuse'->>'version' is distinct from '1' then return false; end if;
 if exists(select 1 from public.spry_diagnostic_imports where source_event_id=p_source) then return false; end if;
 insert into public.spry_diagnostic_revocations(source_event_id) values(p_source) on conflict do nothing;
 return true;
end $$;
revoke all on function public.spry_revoke_diagnostic_code(uuid,text) from public,anon,authenticated;
grant execute on function public.spry_revoke_diagnostic_code(uuid,text) to service_role;
create or replace function public.spry_guard_revoked_diagnostic()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.spry_contact_events where id=new.source_event_id for update;
 if exists(select 1 from public.spry_diagnostic_revocations where source_event_id=new.source_event_id) then
 raise exception 'source unavailable';
 end if;
 return new;
end $$;
revoke all on function public.spry_guard_revoked_diagnostic() from public,anon,authenticated,service_role;
drop trigger if exists spry_guard_revoked_diagnostic on public.spry_diagnostic_imports;
create trigger spry_guard_revoked_diagnostic before insert on public.spry_diagnostic_imports
for each row execute function public.spry_guard_revoked_diagnostic();
commit;
