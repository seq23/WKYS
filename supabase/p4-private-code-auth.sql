-- Disabled until the trusted operator configures the one founder email, SMTP/code
-- template, OTP expiry and rate limits. Keep existing founder MFA requirements.
begin;
alter table public.spry_commercial_settings add column p4_private_code_required boolean not null default false,
 add column p4_founder_email text,
 add constraint p4_founder_email_required check(not p4_private_code_required or (p4_founder_email is not null and length(p4_founder_email)<=254 and p4_founder_email=lower(btrim(p4_founder_email)) and p4_founder_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'));
-- Only the trusted server can resolve an email against real auth identities.
create function public.spry_p4_code_email_allowed(p_email text,p_role text) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from auth.users u cross join public.spry_commercial_settings s
 where s.id and s.p4_private_code_required and lower(u.email)=p_email and (u.banned_until is null or u.banned_until<=now()) and u.deleted_at is null and
 ((p_role='founder' and p_email=s.p4_founder_email and exists(select 1 from public.spry_founders f where f.user_id=u.id)) or
 (p_role='agency' and exists(select 1 from public.spry_wl_members m join public.spry_wl_agencies a on a.id=m.agency_id where m.user_id=u.id and m.active and a.active) and not exists(select 1 from public.spry_founders f where f.user_id=u.id) and not exists(select 1 from public.spry_memberships m where m.user_id=u.id))))
$$;
-- auth.users is not directly readable by service_role on all hosted installations;
-- use a narrowly scoped private definer behind the service-only public wrapper.
alter function public.spry_p4_code_email_allowed(text,text) set schema spry_private;
alter function spry_private.spry_p4_code_email_allowed(text,text) security definer;
revoke all on function spry_private.spry_p4_code_email_allowed(text,text) from public,anon,authenticated;
grant usage on schema spry_private to service_role;
grant execute on function spry_private.spry_p4_code_email_allowed(text,text) to service_role;
create function public.spry_p4_code_email_allowed(p_email text,p_role text) returns boolean language sql stable security invoker set search_path='' as $$select spry_private.spry_p4_code_email_allowed(p_email,p_role)$$;
revoke all on function public.spry_p4_code_email_allowed(text,text) from public,anon,authenticated;
grant execute on function public.spry_p4_code_email_allowed(text,text) to service_role;
-- Actual signed JWT, not caller metadata. Check current verified email and active
-- Auth session, so stale/deleted/revoked identities cannot rely on old claims.
create function spry_private.p4_code_session(p_founder boolean) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select case when not s.p4_private_code_required then true else exists(
 select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and lower(u.email)=lower(auth.jwt()->>'email') and (not p_founder or lower(u.email)=s.p4_founder_email)
 and exists(select 1 from auth.sessions a where a.user_id=u.id and a.id::text=auth.jwt()->>'session_id' and (a.not_after is null or a.not_after>now()))
 and jsonb_typeof(auth.jwt()->'amr')='array' and (auth.jwt()->'amr') @> '[{"method":"otp"}]'::jsonb
 and not ((auth.jwt()->'amr') @> '[{"method":"password"}]'::jsonb)) end from public.spry_commercial_settings s where s.id),false)
$$;
revoke all on function spry_private.p4_code_session(boolean) from public,anon,authenticated;
grant execute on function spry_private.p4_code_session(boolean) to authenticated;
-- Keep self-role readable before TOTP verification but not from password sessions
-- or a different founder identity; all downstream founder/RLS paths reuse it.
alter policy founder_self on public.spry_founders using(user_id=(select auth.uid()) and spry_private.p4_code_session(true));
create or replace function spry_private.founder_session_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.spry_founders where user_id=(select auth.uid())) or (spry_private.p4_code_session(true) and (not coalesce((select founder_mfa_required from public.spry_commercial_settings where id),true) or coalesce((select auth.jwt()->>'aal')='aal2',false)))
$$;
create or replace function spry_private.wl_agency(p_agency uuid,p_admin boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select spry_private.p4_code_session(false) and exists(select 1 from public.spry_wl_members m join public.spry_wl_agencies a on a.id=m.agency_id where m.user_id=auth.uid() and m.agency_id=p_agency and m.active and a.active and not exists(select 1 from public.spry_memberships z where z.user_id=auth.uid()) and not exists(select 1 from public.spry_founders z where z.user_id=auth.uid()) and (not p_admin or m.role='admin'))
$$;
create or replace function public.spry_assessment_reconciliation_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select auth.jwt()->>'aal')='aal2',false) and spry_private.p4_code_session(true) and exists(select 1 from public.spry_founders where user_id=(select auth.uid()))
$$;
commit;
