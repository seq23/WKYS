-- A founder alert whose reply was lost is retried under the same Idempotency-Key. Resend refuses a different
-- body under that key, so the retry has to send the first body, and the first body has to be kept.
-- Reuses the assessment payload store (select and insert only). The assessment path keeps its own function.
-- Additive: one new function and its version row.
begin;
create or replace function public.spry_keep_notice_payload(p_id uuid,p_lease uuid,p_payload text) returns text
language plpgsql security invoker set search_path='' as $$
declare n public.spry_wl_notifications%rowtype; prior text;
begin
 if p_lease is null then return null; end if;
 select * into n from public.spry_wl_notifications where id=p_id for update;
 if not found or n.category='assessment_exception' or n.state<>'running' or n.lease is distinct from p_lease or n.next_at<=clock_timestamp() then return null; end if;
 -- The first body kept wins. A null p_payload only asks for it.
 select payload into prior from public.spry_assessment_notice_payloads where notice_id=p_id;
 if found then return prior; end if;
 if p_payload is null or octet_length(p_payload) not between 1 and 12000 then return null; end if;
 insert into public.spry_assessment_notice_payloads(notice_id,payload) values(p_id,p_payload);
 return p_payload;
end $$;
revoke all on function public.spry_keep_notice_payload(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.spry_keep_notice_payload(uuid,uuid,text) to service_role;
insert into public.spry_schema_version(migration) values('notice-payload-keep') on conflict do nothing;
commit;
