begin;
create table if not exists public.spry_concierge_workload (
 id uuid primary key, actor uuid not null references auth.users(id),
 occurred_on date not null, category text not null check(category in ('presales_call','presales_followup','strategy_consultation','exception')),
 minutes integer not null check(minutes between 1 and 720),
 created_at timestamptz not null default now()
);
alter table public.spry_concierge_workload enable row level security;
revoke all on public.spry_concierge_workload from public,anon,authenticated,service_role;
grant select,insert on public.spry_concierge_workload to service_role;
create or replace function public.spry_log_concierge_workload(p_id uuid,p_actor uuid,p_day date,p_category text,p_minutes integer)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v public.spry_concierge_workload;
begin
 if p_day is null or p_day > current_date or p_day < current_date-90 then raise exception 'Invalid workload date'; end if;
 if not exists(select 1 from public.spry_founders where user_id=p_actor) then raise exception 'Founder required'; end if;
 insert into public.spry_concierge_workload(id,actor,occurred_on,category,minutes)
 values(p_id,p_actor,p_day,p_category,p_minutes) on conflict(id) do nothing;
 select * into strict v from public.spry_concierge_workload where id=p_id;
 if (v.actor,v.occurred_on,v.category,v.minutes) is distinct from (p_actor,p_day,p_category,p_minutes) then raise exception 'Conflicting workload receipt'; end if;
 return jsonb_build_object('id',v.id,'recorded',true);
end $$;
create or replace function public.spry_concierge_workload_summary() returns jsonb
language sql security invoker set search_path='' as $$
 select jsonb_build_object('window_days',30,'rows',coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb))
 from (select category,count(*) as entries,sum(minutes) as minutes
 from public.spry_concierge_workload where occurred_on between current_date-29 and current_date group by category) x;
$$;
revoke all on function public.spry_log_concierge_workload(uuid,uuid,date,text,integer),public.spry_concierge_workload_summary() from public,anon,authenticated;
grant execute on function public.spry_log_concierge_workload(uuid,uuid,date,text,integer),public.spry_concierge_workload_summary() to service_role;
commit;
