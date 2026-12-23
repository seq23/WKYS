-- "Not a real flag" (her ask, c1qnmy, 22 Dec 2026): the founder marks any flag on the review page as not real, and a weekly
-- read turns a flag marked on 2+ different orders into one written finding with a proposed fix.
-- Additive and re-runnable; it never changes a Blueprint, an approval or a delivery, so it can never hold an order.
-- Privacy: the marks cascade-delete with the customer. The weekly findings hold only generic labels and counts, never any
-- customer text, so they outlive a deleted order without keeping anything about it.
begin;

-- 1. One mark per flag per order revision (a second click on the same flag is a no-op).
create table if not exists public.spry_flag_not_real(
 client_id uuid not null references public.spry_clients(id) on delete cascade,
 revision integer not null check (revision >= 1),
 flag_key text not null check (length(flag_key) between 3 and 120),
 source text not null check (source in ('digest','reviewer')),
 flag_label text not null check (length(flag_label) between 1 and 160),
 flag_state text not null default '' check (length(flag_state) <= 40),
 buyer_family text not null default '',
 marked_by uuid,
 created_at timestamptz not null default now(),
 primary key (client_id, revision, flag_key)
);
create index if not exists spry_flag_not_real_key_idx on public.spry_flag_not_real(flag_key);
alter table public.spry_flag_not_real enable row level security;
revoke all on table public.spry_flag_not_real from public,anon,authenticated;

-- 2. One open finding per flag key ("orders" counts different customers' orders, never two revisions of one order), rewritten each week with the newest counts. No customer text.
create table if not exists public.spry_flag_findings(
 flag_key text primary key,
 source text not null check (source in ('digest','reviewer')),
 flag_label text not null,
 times integer not null check (times >= 2),
 orders integer not null check (orders >= 2),
 buyer_families text[] not null default '{}',
 proposed_fix text not null,
 first_week text not null,
 last_week text not null,
 updated_at timestamptz not null default now()
);
alter table public.spry_flag_findings enable row level security;
revoke all on table public.spry_flag_findings from public,anon,authenticated;

-- 3. One row per weekly read, even when nothing repeated, so "it ran and found nothing" is visible and a week never reads twice.
create table if not exists public.spry_flag_weekly_runs(
 week text primary key check (week ~ '^[0-9]{4}-W[0-9]{2}$'),
 ran_at timestamptz not null default now(),
 marks_read integer not null check (marks_read >= 0),
 findings integer not null check (findings >= 0)
);
alter table public.spry_flag_weekly_runs enable row level security;
revoke all on table public.spry_flag_weekly_runs from public,anon,authenticated;

-- 4. Owner marks a flag as not real. Records only: the order's state, approval and delivery are untouched.
create or replace function public.spry_blueprint_not_a_flag(
 p_client uuid,
 p_revision integer,
 p_flag_key text,
 p_source text,
 p_label text,
 p_state text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 fam text;
 n integer;
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 if p_revision is null or p_revision < 1 then raise exception 'revision required';end if;
 if p_source not in ('digest','reviewer') then raise exception 'source must be digest or reviewer';end if;
 if length(coalesce(p_flag_key,'')) not between 3 and 120 or length(btrim(coalesce(p_label,''))) not between 1 and 160 then
  raise exception 'flag key and label required';
 end if;
 if not exists(select 1 from public.spry_clients where id=p_client) then raise exception 'order not found';end if;
 select coalesce(a.answers->>'buyer_family','') into fam from public.spry_assessments a where a.client_id=p_client;
 insert into public.spry_flag_not_real(client_id,revision,flag_key,source,flag_label,flag_state,buyer_family,marked_by)
 values(p_client,p_revision,p_flag_key,p_source,btrim(p_label),left(coalesce(p_state,''),40),coalesce(fam,''),auth.uid())
 on conflict do nothing;
 get diagnostics n = row_count;
 return jsonb_build_object('recorded',true,'already_marked',n=0,'client_id',p_client,'revision',p_revision,'flag_key',p_flag_key);
end $$;

-- 5. Which flag keys this order revision already has marked (so the button reads "Marked" after a reload).
create or replace function public.spry_flag_not_real_keys(p_client uuid,p_revision integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 return coalesce((select jsonb_agg(flag_key order by flag_key) from public.spry_flag_not_real where client_id=p_client and revision=p_revision),'[]'::jsonb);
end $$;

-- 6. Weekly read, step 1: unless this week was already read, the flags marked on 2+ different orders.
create or replace function public.spry_flag_repeat_read(p_week text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;total integer;
begin
 if p_week !~ '^[0-9]{4}-W[0-9]{2}$' then raise exception 'week required';end if;
 if exists(select 1 from public.spry_flag_weekly_runs where week=p_week) then return jsonb_build_object('state','not_due','week',p_week);end if;
 select count(*) into total from public.spry_flag_not_real;
 select coalesce(jsonb_agg(row_to_json(t)::jsonb),'[]'::jsonb) into v from (
  select flag_key,min(source) as source,min(flag_label) as flag_label,count(*)::integer as times,
   count(distinct client_id)::integer as orders,
   array_agg(distinct buyer_family) filter (where buyer_family<>'') as buyer_families
  from public.spry_flag_not_real group by flag_key
  having count(distinct client_id)>=2
  order by count(*) desc,flag_key limit 200
 ) t;
 return jsonb_build_object('state','read','week',p_week,'marks_read',total,'rows',v);
end $$;

-- 7. Weekly read, step 2: save the written findings and the run record in one go.
create or replace function public.spry_flag_findings_save(p_week text,p_marks_read integer,p_rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;n integer:=0;
begin
 if p_week !~ '^[0-9]{4}-W[0-9]{2}$' then raise exception 'week required';end if;
 if jsonb_typeof(coalesce(p_rows,'[]'::jsonb))<>'array' then raise exception 'rows must be an array';end if;
 if exists(select 1 from public.spry_flag_weekly_runs where week=p_week) then return jsonb_build_object('state','not_due','week',p_week);end if;
 for r in select * from jsonb_array_elements(coalesce(p_rows,'[]'::jsonb)) loop
  insert into public.spry_flag_findings(flag_key,source,flag_label,times,orders,buyer_families,proposed_fix,first_week,last_week)
  values(r->>'flag_key',r->>'source',left(r->>'flag_label',160),(r->>'times')::integer,(r->>'orders')::integer,
   coalesce(array(select jsonb_array_elements_text(coalesce(r->'buyer_families','[]'::jsonb))),'{}'),left(r->>'proposed_fix',2000),p_week,p_week)
  on conflict (flag_key) do update set times=excluded.times,orders=excluded.orders,buyer_families=excluded.buyer_families,
   proposed_fix=excluded.proposed_fix,flag_label=excluded.flag_label,last_week=excluded.last_week,updated_at=now();
  n:=n+1;
 end loop;
 insert into public.spry_flag_weekly_runs(week,marks_read,findings) values(p_week,greatest(coalesce(p_marks_read,0),0),n);
 return jsonb_build_object('state','saved','week',p_week,'findings',n);
end $$;

-- 8. The founder page reads the findings and the last weekly run.
create or replace function public.spry_flag_findings_list()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required';end if;
 return jsonb_build_object(
  'last_run',(select to_jsonb(w) from public.spry_flag_weekly_runs w order by week desc limit 1),
  'findings',coalesce((select jsonb_agg(to_jsonb(f) order by f.times desc,f.flag_key) from public.spry_flag_findings f),'[]'::jsonb));
end $$;

revoke all on function
 public.spry_blueprint_not_a_flag(uuid,integer,text,text,text,text),
 public.spry_flag_not_real_keys(uuid,integer),
 public.spry_flag_repeat_read(text),
 public.spry_flag_findings_save(text,integer,jsonb),
 public.spry_flag_findings_list()
from public,anon,authenticated;
grant execute on function
 public.spry_blueprint_not_a_flag(uuid,integer,text,text,text,text),
 public.spry_flag_not_real_keys(uuid,integer),
 public.spry_flag_findings_list()
to authenticated;
grant execute on function
 public.spry_flag_repeat_read(text),
 public.spry_flag_findings_save(text,integer,jsonb)
to service_role;

insert into public.spry_schema_version(migration) values('not-a-flag') on conflict do nothing;
commit;
