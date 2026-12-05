-- P0.2: additive, service-only entry point for verified Checkout events.
-- Preserve the existing rotation/cancellation/receipt transaction. No backfill,
-- credit release, provider action or change to already recorded paid orders.
begin;
create function public.spry_apply_p0_checkout_event(p_order uuid,p_session text,p_amount integer,p_email text,p_intent text,p_event text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.spry_orders%rowtype; c public.spry_contacts%rowtype;
begin
 select * into o from public.spry_orders where id=p_order for update;
 if not found then raise exception 'unknown order'; end if;
 if o.kind='assessment' then
  if o.amount<>150000 or p_amount is distinct from 150000 or p_session is null or p_session !~ '^cs_live_[A-Za-z0-9]+$' then raise exception 'Blueprint payment mismatch'; end if;
  -- Already committed receipts are replayed through the existing identity checks.
  -- Do not retroactively require a new agreement for a historical paid receipt.
  if not exists(select 1 from public.spry_checkout_event_receipts where event_id=p_event) then
   select * into c from public.spry_contacts where id=o.contact_id for update;
   if not found or lower(p_email) is distinct from c.email then raise exception 'Blueprint purchaser mismatch'; end if;
   if o.status='pending' then
    -- Provider creation can complete before the session binding PATCH. Stripe must
    -- retry this event rather than activate an unbound first purchase. Preserve
    -- existing prior-session/unresolved-rotation hold behavior.
    if o.stripe_session is distinct from p_session and not exists(
     select 1 from public.spry_checkout_rotations r where r.order_id=o.id
      and (r.previous_session=p_session or r.next_session is null)
    ) then raise exception 'Blueprint checkout is not bound'; end if;
    if not exists(select 1 from public.spry_agreement_acceptances a
     join public.spry_agreement_templates t on t.id=a.template_id and t.kind='assessment'
     where a.order_id=o.id and a.contact_id=c.id and a.signer_email=c.email
     and length(btrim(t.counsel_reference)) between 8 and 200
     and t.body_hash=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(t.body,'UTF8')),'hex'))
    then raise exception 'Blueprint purchase agreement required'; end if;
    if c.stage='closed' then raise exception 'Blueprint contact unavailable'; end if;
   end if;
  end if;
 end if;
 return public.spry_apply_checkout_event(p_order,p_session,p_amount,p_email,p_intent,p_event);
end $$;
revoke all on function public.spry_apply_p0_checkout_event(uuid,text,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.spry_apply_p0_checkout_event(uuid,text,integer,text,text,text) to service_role;

-- Do not create a new membership for a closed/suspended or anonymous identity.
-- Existing memberships and existing RLS tier restrictions are preserved.
create or replace function public.spry_claim_workspace(p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 insert into public.spry_memberships(client_id,user_id)
 select c.client_id,u.id from public.spry_contacts c
 join auth.users u on lower(u.email)=c.email
 join public.spry_orders o on o.contact_id=c.id and o.kind='assessment' and o.status='paid'
 join public.spry_clients w on w.id=c.client_id and w.service_tier<>'suspended'
 where u.id=p_user and u.email_confirmed_at is not null and c.stage<>'closed'
 and coalesce((pg_catalog.to_jsonb(u)->>'is_anonymous')::boolean,false)=false
 on conflict do nothing;
end $$;
revoke all on function public.spry_claim_workspace(uuid) from public,anon,authenticated;
grant execute on function public.spry_claim_workspace(uuid) to service_role;
commit;
