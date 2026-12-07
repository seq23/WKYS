-- Rollback-only PostgreSQL regression for blueprint-founder-team-access.sql.
-- Proves:
-- 1. spry_founder_team_list() requires MFA Blueprint owner session and returns founder/owner roles.
-- 2. spry_founder_team_grant() grants Founder + Blueprint Reviewer or Founder-only and logs an audit event.
-- 3. spry_founder_team_revoke() hard-refuses revoking auth.uid() so an owner can never lock themselves out.
-- 4. spry_founder_team_revoke() revokes another team member cleanly and logs an audit event.
begin;
do $$
declare
 owner_u uuid:=gen_random_uuid();
 teammate_u uuid:=gen_random_uuid();
 owner_sess uuid:=gen_random_uuid();
 team_rows jsonb;
 grant_res jsonb;
 revoke_res jsonb;
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at)
 values
  (owner_u,'authenticated','authenticated',owner_u::text||'@example.invalid',now(),now(),now()),
  (teammate_u,'authenticated','authenticated',teammate_u::text||'@example.invalid',now(),now(),now());
 insert into auth.sessions(id,user_id,created_at,updated_at)
 values (owner_sess,owner_u,now(),now());
 insert into public.spry_founders(user_id) values(owner_u);
 insert into public.spry_blueprint_owners(user_id) values(owner_u);

 -- Unauthenticated / non-MFA call must fail
 begin
  perform public.spry_founder_team_list();
  raise exception 'unauthenticated team_list allowed';
 exception when raise_exception then
  if sqlerrm not like '%owner authorization required%' then raise; end if;
 end;

 -- Simulate enrolled MFA owner session
 perform set_config('request.jwt.claim.sub',owner_u::text,true),
  set_config('request.jwt.claims',jsonb_build_object('sub',owner_u,'email',owner_u::text||'@example.invalid','session_id',owner_sess,'role','authenticated','aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','otp'),jsonb_build_object('method','totp')))::text,true);

 -- 1. Grant teammate Founder + Blueprint Reviewer
 grant_res:=public.spry_founder_team_grant(teammate_u,true,'Adding senior Blueprint reviewer for cockpit coverage.');
 if not coalesce((grant_res->>'granted')::boolean,false) or not coalesce((grant_res->>'is_blueprint_owner')::boolean,false) then
  raise exception 'team grant failed';
 end if;

 -- 2. Verify list returns both owner and teammate, and 6-digit email code allows any confirmed spry_founders member
 team_rows:=public.spry_founder_team_list();
 if not exists(select 1 from jsonb_array_elements(team_rows) e where e->>'user_id'=owner_u::text and (e->>'is_self')::boolean) then
  raise exception 'team list missing self owner';
 end if;
 if not exists(select 1 from jsonb_array_elements(team_rows) e where e->>'user_id'=teammate_u::text and (e->>'is_founder')::boolean and (e->>'is_blueprint_owner')::boolean) then
  raise exception 'team list missing granted teammate';
 end if;
 update public.spry_commercial_settings set p4_private_code_required=true,p4_founder_email=owner_u::text||'@example.invalid' where id;
 if not public.spry_p4_code_email_allowed(teammate_u::text||'@example.invalid','founder') then
  raise exception 'granted founder teammate must be allowed for 6-digit email code sign-in';
 end if;

 -- 3. Hard-refuse self-revoke and self-demote
 begin
  perform public.spry_founder_team_revoke(owner_u,'Attempting accidental self-lockout');
  raise exception 'self-revoke was allowed';
 exception when raise_exception then
  if sqlerrm not like '%Cannot revoke your own founder access%' then raise; end if;
 end;
 begin
  perform public.spry_founder_team_grant(owner_u,false,'Attempting accidental self-demotion');
  raise exception 'self-demote was allowed';
 exception when raise_exception then
  if sqlerrm not like '%Cannot remove your own Blueprint owner access%' then raise; end if;
 end;

 -- 4. Revoke teammate cleanly
 revoke_res:=public.spry_founder_team_revoke(teammate_u,'Offboarding teammate after project handoff.');
 if not coalesce((revoke_res->>'revoked')::boolean,false) then
  raise exception 'teammate revoke failed';
 end if;
 if exists(select 1 from public.spry_founders where user_id=teammate_u) or exists(select 1 from public.spry_blueprint_owners where user_id=teammate_u) then
  raise exception 'teammate still present after revoke';
 end if;
 if (select count(*) from public.spry_founder_team_events where target_user_id=teammate_u) <> 2 then
  raise exception 'expected grant + revoke audit events for teammate';
 end if;
end $$;
rollback;
