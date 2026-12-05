-- Independent prepayment intake. No workspace, credit, order or entitlement is created here.
begin;
create table public.spry_direct_transformations (
 contact_id uuid primary key references public.spry_contacts(id),
 owner_id uuid not null references auth.users(id),
 revision integer not null default 1 check(revision>0),
 intake jsonb not null check(jsonb_typeof(intake)='object'),
 submitted_at timestamptz not null default now(),
 scope jsonb, approved_by uuid references auth.users(id), approved_at timestamptz,
 check ((scope is null and approved_by is null and approved_at is null) or (scope is not null and jsonb_typeof(scope)='object' and approved_by is not null and approved_at is not null))
);
alter table public.spry_direct_transformations enable row level security;
revoke all on public.spry_direct_transformations from public,anon,authenticated;
grant select,insert,update on public.spry_direct_transformations to service_role;
create function public.spry_direct_intake(p_user uuid,p_email text,p_name text,p_company text,p_intake jsonb,p_revision integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.spry_contacts%rowtype; r public.spry_direct_transformations%rowtype;
begin
 if not exists(select 1 from auth.users where id=p_user and lower(email)=p_email and email_confirmed_at is not null) then raise exception 'verified owner required'; end if;
 if p_revision is null or p_revision<0 or p_name is null or p_company is null then raise exception 'invalid intake'; end if;
 if jsonb_typeof(p_intake) is distinct from 'object' or not (p_intake ?& array['goals','workflows','systems','constraints']) or (select count(*) from jsonb_object_keys(p_intake))<>4 or exists(select 1 from jsonb_each(p_intake) e where jsonb_typeof(e.value)<>'string' or length(btrim(e.value #>> '{}')) not between 10 and 4000) or length(btrim(p_name)) not between 1 and 120 or length(p_company)>160 then raise exception 'invalid intake'; end if;
 insert into public.spry_contacts(email,name,company,source) values(p_email,p_name,p_company,'direct_transformation') on conflict(email) do nothing;
 select * into c from public.spry_contacts where email=p_email for update;
 if c.client_id is not null or exists(select 1 from public.spry_orders where contact_id=c.id) then raise exception 'existing purchase requires concierge review'; end if;
 select * into r from public.spry_direct_transformations where contact_id=c.id for update;
 if found then
  if r.owner_id<>p_user or r.approved_at is not null or r.revision<>p_revision then raise exception 'intake changed or approved'; end if;
  update public.spry_direct_transformations set intake=p_intake,revision=revision+1,submitted_at=now() where contact_id=c.id returning * into r;
 else
  if p_revision<>0 then raise exception 'intake changed'; end if;
  insert into public.spry_direct_transformations(contact_id,owner_id,intake) values(c.id,p_user,p_intake) returning * into r;
 end if;
 insert into public.spry_funnel_audit(actor,action,target) values(p_user,'direct_transformation_intake',c.id);
 return jsonb_build_object('revision',r.revision,'intake',r.intake,'submitted_at',r.submitted_at,'scope',r.scope,'approved_at',r.approved_at);
end $$;
create function public.spry_approve_direct_scope(p_contact uuid,p_actor uuid,p_revision integer,p_scope jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare c public.spry_contacts%rowtype; r public.spry_direct_transformations%rowtype;
begin
 if p_revision is null or p_revision<1 then raise exception 'invalid revision'; end if;
 if not exists(select 1 from public.spry_founders where user_id=p_actor) then raise exception 'founder required'; end if;
 if jsonb_typeof(p_scope) is distinct from 'object' or not (p_scope ?& array['deliverables','dependencies','milestones','acceptance','exclusions','handover']) or (select count(*) from jsonb_object_keys(p_scope))<>6 or exists(select 1 from jsonb_each(p_scope) e where jsonb_typeof(e.value)<>'string' or length(btrim(e.value #>> '{}')) not between 20 and 3000 or (e.value #>> '{}') ~* '\[complete\]|\{\{|\}\}') then raise exception 'complete scope required'; end if;
 select * into c from public.spry_contacts where id=p_contact for update;
 if not found or c.client_id is not null or exists(select 1 from public.spry_orders where contact_id=p_contact) then raise exception 'existing purchase requires concierge review'; end if;
 select * into r from public.spry_direct_transformations where contact_id=p_contact for update;
 if not found or r.revision<>p_revision or r.approved_at is not null then raise exception 'intake changed or approved'; end if;
 if not exists(select 1 from auth.users where id=r.owner_id and lower(email)=c.email and email_confirmed_at is not null) then raise exception 'verified owner required'; end if;
 update public.spry_direct_transformations set scope=p_scope,approved_by=p_actor,approved_at=now() where contact_id=p_contact;
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'direct_transformation_scope_approved',p_contact);
 return true;
end $$;
revoke all on function public.spry_direct_intake(uuid,text,text,text,jsonb,integer),public.spry_approve_direct_scope(uuid,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.spry_direct_intake(uuid,text,text,text,jsonb,integer),public.spry_approve_direct_scope(uuid,uuid,integer,jsonb) to service_role;
commit;
