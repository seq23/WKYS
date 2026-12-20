-- WKYS (her ask 20 Dec 2026): "make GIFT150 a code that runs permanently so i can just offer 10% off to who i want when
-- iw ant indefinitely". The same binder as post-purchase-drip-referral.sql with its 1 Jan 2027 cut-off removed; nothing
-- else changes. Re-runnable.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
create or replace function public.spry_bind_public_promo_code(
  p_order uuid,
  p_code text,
  p_recovery_hash text
) returns boolean language plpgsql security invoker set search_path='' as $$
declare
  o public.spry_orders%rowtype;
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_amount integer;
begin
  if v_code = 'GIFT150' then
    v_amount := 135000;
  elsif v_code = 'CHARLESTON100' then
    v_amount := 140000;
  else
    return false;
  end if;
  select * into o from public.spry_orders where id = p_order for update;
  if not found or o.kind <> 'assessment' or o.status <> 'pending' or o.stripe_session is not null or o.blueprint_test_promotion_id is not null or o.referral_code_id is not null then
    return false;
  end if;
  if o.checkout_recovery_hash is distinct from p_recovery_hash then
    return false;
  end if;
  update public.spry_orders
    set referral_code = v_code,
        amount = v_amount
    where id = o.id;
  return true;
end $$;

revoke all on function public.spry_bind_public_promo_code(uuid, text, text) from public, anon, authenticated;
grant execute on function public.spry_bind_public_promo_code(uuid, text, text) to service_role;
insert into public.spry_schema_version(migration) values('gift150-permanent') on conflict do nothing;
commit;
