begin;
-- Her ruling (7 Dec 2026): confirmed founders (seq.taylor@gmail.com, hello@wekeepyouspry.com,
-- and any team founder granted via spry_founders) can sign into /fulfillment directly with
-- a 6-digit email code to inspect and manage fulfillment, while outside agency accounts
-- remain strictly separated from founder and customer accounts.
create or replace function spry_private.spry_p4_code_email_allowed(p_email text,p_role text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from auth.users u cross join public.spry_commercial_settings s
  where s.id and s.p4_private_code_required
   and lower(u.email)=lower(btrim(coalesce(p_email,'')))
   and (u.banned_until is null or u.banned_until<=now())
   and u.deleted_at is null
   and (
    (p_role in ('founder','agency') and u.email_confirmed_at is not null and exists(select 1 from public.spry_founders f where f.user_id=u.id))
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
commit;
