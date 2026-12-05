-- Select only eligible paid contacts; do not replay ambiguous provider sends.
begin;
create or replace function public.spry_next_paid_invitation()
returns jsonb language sql security invoker set search_path='' as $$
 select to_jsonb(c) from public.spry_contacts c
 join public.spry_clients cl on cl.id=c.client_id
 where c.invite_status='not_sent' and c.stage<>'closed'
 and cl.service_tier<>'suspended'
 and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid')
 order by c.created_at,c.id limit 1
$$;
revoke all on function public.spry_next_paid_invitation() from public,anon,authenticated;
grant execute on function public.spry_next_paid_invitation() to service_role;
commit;
