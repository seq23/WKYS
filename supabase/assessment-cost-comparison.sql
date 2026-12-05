-- Append-only founder-attested comparison. No budget mutation or invoice attribution.
begin;
create table public.spry_assessment_cost_comparisons (
 id uuid primary key,
 observation_id uuid not null references public.spry_assessment_cost_observations(id),
 actor uuid not null references auth.users(id),
 reported_microusd bigint not null check(reported_microusd between 0 and 9007199254740991),
 reserved_microusd bigint not null check(reserved_microusd between 0 and 9007199254740991),
 unreported_count bigint not null check(unreported_count between 0 and 9007199254740991),
 actual_microusd bigint not null,
 actual_minus_reported_microusd bigint generated always as (case when unreported_count=0 then actual_microusd-reported_microusd else null end) stored,
 actual_minus_reserved_microusd bigint generated always as (actual_microusd-reserved_microusd) stored,
 note text not null check(length(note) between 20 and 1000),
 created_at timestamptz not null default clock_timestamp()
);
alter table public.spry_assessment_cost_comparisons enable row level security;
revoke all on public.spry_assessment_cost_comparisons from public,anon,authenticated,service_role;
grant select,insert on public.spry_assessment_cost_comparisons to service_role;
create function public.spry_record_cost_comparison(p_request uuid,p_observation uuid,p_actor uuid,p_reported bigint,p_reserved bigint,p_unreported bigint,p_note text) returns uuid
language plpgsql security invoker set search_path='' as $$
declare o public.spry_assessment_cost_observations%rowtype; c public.spry_assessment_cost_comparisons%rowtype;
begin
 if not exists(select 1 from public.spry_founders where user_id=p_actor) then return null; end if;
 select * into o from public.spry_assessment_cost_observations where id=p_observation;
 if not found or o.currency<>'USD' or abs(o.amount_minor)>100000000000 then return null; end if;
 insert into public.spry_assessment_cost_comparisons(id,observation_id,actor,reported_microusd,reserved_microusd,unreported_count,actual_microusd,note)
 values(p_request,p_observation,p_actor,p_reported,p_reserved,p_unreported,o.amount_minor*10000,p_note)
 on conflict(id) do nothing;
 select * into c from public.spry_assessment_cost_comparisons where id=p_request;
 if c.observation_id is distinct from p_observation or c.actor is distinct from p_actor or c.reported_microusd is distinct from p_reported or c.reserved_microusd is distinct from p_reserved or c.unreported_count is distinct from p_unreported or c.note is distinct from p_note then return null; end if;
 return c.id;
end $$;
revoke all on function public.spry_record_cost_comparison(uuid,uuid,uuid,bigint,bigint,bigint,text) from public,anon,authenticated;
grant execute on function public.spry_record_cost_comparison(uuid,uuid,uuid,bigint,bigint,bigint,text) to service_role;
commit;
