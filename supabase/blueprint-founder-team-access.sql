-- Founder Cockpit Phase 2: MFA-guarded Team & Access management RPCs
-- Additive and re-runnable. Apply after blueprint-founder-cockpit.sql.
begin;

create table if not exists public.spry_founder_team_events(
 id uuid primary key default gen_random_uuid(),
 actor uuid not null references auth.users(id),
 target_user_id uuid not null references auth.users(id),
 action text not null check (action in ('grant','revoke')),
 blueprint_owner boolean not null default false,
 reason text not null check (length(btrim(reason)) between 8 and 500),
 created_at timestamptz not null default now()
);
alter table public.spry_founder_team_events enable row level security;
revoke all on table public.spry_founder_team_events from public,anon,authenticated;

create or replace function public.spry_founder_team_list()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 has_mfa_table boolean:=to_regclass('auth.mfa_factors') is not null;
 rows_json jsonb;
begin
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required'; end if;
 if has_mfa_table then
  execute $q$
   select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', u.id,
    'email', coalesce(u.email, ''),
    'is_founder', (f.user_id is not null),
    'is_blueprint_owner', (o.user_id is not null),
    'verified_mfa', exists(select 1 from auth.mfa_factors m where m.user_id = u.id and m.status = 'verified'),
    'is_self', (u.id = auth.uid()),
    'created_at', u.created_at
   ) order by (o.user_id is not null) desc, u.created_at asc), '[]'::jsonb)
   from auth.users u
   left join public.spry_founders f on f.user_id = u.id
   left join public.spry_blueprint_owners o on o.user_id = u.id
   where f.user_id is not null or o.user_id is not null
  $q$ into rows_json;
 else
  select coalesce(jsonb_agg(jsonb_build_object(
   'user_id', u.id,
   'email', coalesce(u.email, ''),
   'is_founder', (f.user_id is not null),
   'is_blueprint_owner', (o.user_id is not null),
   'verified_mfa', false,
   'is_self', (u.id = auth.uid()),
   'created_at', u.created_at
  ) order by (o.user_id is not null) desc, u.created_at asc), '[]'::jsonb)
  into rows_json
  from auth.users u
  left join public.spry_founders f on f.user_id = u.id
  left join public.spry_blueprint_owners o on o.user_id = u.id
  where f.user_id is not null or o.user_id is not null;
 end if;
 return coalesce(rows_json, '[]'::jsonb);
end $$;

create or replace function public.spry_founder_team_grant(
 p_user_id uuid,
 p_blueprint_owner boolean,
 p_reason text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 clean_reason text:=btrim(coalesce(p_reason,''));
 want_owner boolean:=coalesce(p_blueprint_owner,false);
begin
 perform pg_advisory_xact_lock(124914,15);
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required'; end if;
 if p_user_id is null or not exists(select 1 from auth.users where id=p_user_id) then
  raise exception 'valid target user required';
 end if;
 if length(clean_reason) not between 8 and 500 then
  raise exception 'team grant reason of 8 to 500 characters required';
 end if;
 if exists(select 1 from public.spry_memberships where user_id=p_user_id)
 or exists(select 1 from public.spry_wl_members where user_id=p_user_id) then
  raise exception 'Separate founder identity required';
 end if;
 if p_user_id = auth.uid() and not want_owner then
  raise exception 'Cannot remove your own Blueprint owner access';
 end if;
 insert into public.spry_founders(user_id) values(p_user_id) on conflict(user_id) do nothing;
 if want_owner then
  insert into public.spry_blueprint_owners(user_id) values(p_user_id) on conflict(user_id) do nothing;
 else
  delete from public.spry_blueprint_owners where user_id=p_user_id;
 end if;
 insert into public.spry_founder_team_events(actor,target_user_id,action,blueprint_owner,reason)
 values(auth.uid(),p_user_id,'grant',want_owner,clean_reason);
 return jsonb_build_object(
  'granted',true,
  'user_id',p_user_id,
  'is_founder',true,
  'is_blueprint_owner',want_owner
 );
end $$;

create or replace function public.spry_founder_team_revoke(
 p_user_id uuid,
 p_reason text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 clean_reason text:=btrim(coalesce(p_reason,''));
begin
 perform pg_advisory_xact_lock(124914,15);
 if not public.spry_blueprint_owner_allowed() then raise exception 'owner authorization required'; end if;
 if p_user_id is null or p_user_id = auth.uid() then
  raise exception 'Cannot revoke your own founder access';
 end if;
 if length(clean_reason) not between 8 and 500 then
  raise exception 'team revoke reason of 8 to 500 characters required';
 end if;
 if not exists(select 1 from public.spry_founders where user_id=p_user_id)
 and not exists(select 1 from public.spry_blueprint_owners where user_id=p_user_id) then
  raise exception 'target user does not hold founder access';
 end if;
 delete from public.spry_blueprint_owners where user_id=p_user_id;
 delete from public.spry_founders where user_id=p_user_id;
 insert into public.spry_founder_team_events(actor,target_user_id,action,blueprint_owner,reason)
 values(auth.uid(),p_user_id,'revoke',false,clean_reason);
 return jsonb_build_object(
  'revoked',true,
  'user_id',p_user_id
 );
end $$;

revoke all on function
 public.spry_founder_team_list(),
 public.spry_founder_team_grant(uuid,boolean,text),
 public.spry_founder_team_revoke(uuid,text)
from public,anon,authenticated;

grant execute on function
 public.spry_founder_team_list(),
 public.spry_founder_team_grant(uuid,boolean,text),
 public.spry_founder_team_revoke(uuid,text)
to authenticated;

-- Allow ANY confirmed founder in public.spry_founders (not just the single p4_founder_email)
-- to sign into /founder with a 6-digit email verification code.
create or replace function spry_private.spry_p4_code_email_allowed(p_email text,p_role text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from auth.users u cross join public.spry_commercial_settings s
  where s.id and s.p4_private_code_required
   and lower(u.email)=lower(btrim(coalesce(p_email,'')))
   and (u.banned_until is null or u.banned_until<=now())
   and u.deleted_at is null
   and (
    (p_role='founder' and u.email_confirmed_at is not null and exists(select 1 from public.spry_founders f where f.user_id=u.id))
    or
    (p_role='agency'
     and exists(select 1 from public.spry_wl_members m join public.spry_wl_agencies a on a.id=m.agency_id where m.user_id=u.id and m.active and a.active)
     and not exists(select 1 from public.spry_founders f where f.user_id=u.id)
     and not exists(select 1 from public.spry_memberships m where m.user_id=u.id))
   )
 )
$$;
revoke all on function spry_private.spry_p4_code_email_allowed(text,text) from public,anon,authenticated;
grant execute on function spry_private.spry_p4_code_email_allowed(text,text) to service_role;

-- Allow ANY confirmed founder in public.spry_founders (and backup password + MFA for founders)
-- while keeping agency/fulfillment strictly email-OTP only (no password sessions).
create or replace function spry_private.p4_code_session(p_founder boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select case when not s.p4_private_code_required then true else exists(
  select 1 from auth.users u
  where u.id=auth.uid()
   and u.email_confirmed_at is not null
   and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=now())
   and lower(u.email)=lower(auth.jwt()->>'email')
   and (not p_founder or exists(select 1 from public.spry_founders f where f.user_id=u.id))
   and exists(select 1 from auth.sessions a where a.user_id=u.id and a.id::text=auth.jwt()->>'session_id' and (a.not_after is null or a.not_after>now()))
   and jsonb_typeof(auth.jwt()->'amr')='array'
   and (
    ((auth.jwt()->'amr') @> '[{"method":"otp"}]'::jsonb and not ((auth.jwt()->'amr') @> '[{"method":"password"}]'::jsonb))
    or
    (p_founder and (auth.jwt()->'amr') @> '[{"method":"password"}]'::jsonb)
   )
 ) end from public.spry_commercial_settings s where s.id),false)
$$;
revoke all on function spry_private.p4_code_session(boolean) from public,anon,authenticated;
grant execute on function spry_private.p4_code_session(boolean) to authenticated;

-- Respect founder_mfa_required consistently across blueprint owner and reconciliation gates
-- (defaults to true in spry_commercial_settings; when explicitly disabled, password or OTP
-- founder sessions unlock all founder panels without forcing a TOTP authenticator).
create or replace function public.spry_blueprint_owner_allowed()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
  and exists(select 1 from public.spry_blueprint_owners o join public.spry_founders f on f.user_id=o.user_id where o.user_id=auth.uid())
  and spry_private.founder_session_allowed()
  and (not coalesce((select founder_mfa_required from public.spry_commercial_settings where id),true) or coalesce((auth.jwt()->>'aal')='aal2',false))
$$;
create or replace function public.spry_assessment_reconciliation_allowed()
returns boolean language sql stable security definer set search_path='' as $$
 select (not coalesce((select founder_mfa_required from public.spry_commercial_settings where id),true) or coalesce((select auth.jwt()->>'aal')='aal2',false))
  and spry_private.p4_code_session(true)
  and exists(select 1 from public.spry_founders where user_id=(select auth.uid()))
$$;
grant execute on function spry_private.spry_p4_code_email_allowed(text,text) to service_role;

create or replace function spry_private.p4_code_session(p_founder boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select case when not s.p4_private_code_required then true else exists(
  select 1 from auth.users u
  where u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null
   and (u.banned_until is null or u.banned_until<=now())
   and lower(u.email)=lower(auth.jwt()->>'email')
   and (not p_founder or exists(select 1 from public.spry_founders f where f.user_id=u.id))
   and exists(select 1 from auth.sessions a where a.user_id=u.id and a.id::text=auth.jwt()->>'session_id' and (a.not_after is null or a.not_after>now()))
   and jsonb_typeof(auth.jwt()->'amr')='array' and (auth.jwt()->'amr') @> '[{"method":"otp"}]'::jsonb
   and not ((auth.jwt()->'amr') @> '[{"method":"password"}]'::jsonb)
 ) end from public.spry_commercial_settings s where s.id),false)
$$;
revoke all on function spry_private.p4_code_session(boolean) from public,anon,authenticated;
grant execute on function spry_private.p4_code_session(boolean) to authenticated;

-- Respect founder_mfa_required consistently across blueprint owner and reconciliation gates
-- (defaults to true in spry_commercial_settings; when explicitly disabled, password or OTP
-- founder sessions unlock all founder panels without forcing a TOTP authenticator).
create or replace function public.spry_blueprint_owner_allowed()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
  and exists(select 1 from public.spry_blueprint_owners o join public.spry_founders f on f.user_id=o.user_id where o.user_id=auth.uid())
  and spry_private.founder_session_allowed()
  and (not coalesce((select founder_mfa_required from public.spry_commercial_settings where id),true) or coalesce((auth.jwt()->>'aal')='aal2',false))
$$;
create or replace function public.spry_assessment_reconciliation_allowed()
returns boolean language sql stable security definer set search_path='' as $$
 select (not coalesce((select founder_mfa_required from public.spry_commercial_settings where id),true) or coalesce((select auth.jwt()->>'aal')='aal2',false))
  and spry_private.p4_code_session(true)
  and exists(select 1 from public.spry_founders where user_id=(select auth.uid()))
$$;

commit;
