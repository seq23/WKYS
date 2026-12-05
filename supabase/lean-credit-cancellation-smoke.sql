-- Rollback-only, synthetic. Run on a disposable isolated database after all migrations.
-- No payment, signature or email provider calls. Concurrent sessions are a separate test.
begin;
do $$
declare
 buyer uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid();
 email_address text:=buyer::text||'@example.invalid';
 contact uuid; workspace uuid; blueprint uuid; original uuid; replacement uuid;
 rejected boolean;
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at)
 values(buyer,'authenticated','authenticated',email_address,now(),now(),now()),
       (stranger,'authenticated','authenticated',stranger::text||'@example.invalid',now(),now(),now());
 insert into public.spry_clients(name,service_tier) values('Synthetic credit cancellation','assessment') returning id into workspace;
 insert into public.spry_memberships(client_id,user_id) values(workspace,buyer);
 insert into public.spry_contacts(email,name,source,client_id) values(email_address,'Synthetic buyer','fixture',workspace) returning id into contact;
 insert into public.spry_orders(contact_id,kind,amount,status,paid_at) values(contact,'assessment',150000,'paid',now()) returning id into blueprint;
 insert into public.spry_orders(contact_id,kind,amount,proposal_revision) values(contact,'implementation',850000,2) returning id into original;
 if (select blueprint_credit_order_id from public.spry_orders where id=original) is distinct from blueprint then raise exception 'exact credit association missing'; end if;
 if not public.spry_unattempted_implementation(original) then raise exception 'unattempted order should be eligible'; end if;
 rejected:=false;
 begin insert into public.spry_orders(contact_id,kind,amount,proposal_revision) values(contact,'implementation',850000,2);
 exception when unique_violation or raise_exception then rejected:=true; end;
 if not rejected then raise exception 'duplicate active credit accepted'; end if;
 if public.spry_cancel_unattempted_implementation(original,workspace,stranger,email_address) then raise exception 'foreign user canceled order'; end if;
 if public.spry_cancel_unattempted_implementation(original,workspace,buyer,'other@example.invalid') then raise exception 'foreign email canceled order'; end if;
 if not public.spry_cancel_unattempted_implementation(original,workspace,buyer,email_address) then raise exception 'owner cancellation failed'; end if;
 if not public.spry_cancel_unattempted_implementation(original,workspace,buyer,email_address) then raise exception 'cancellation replay failed'; end if;
 if (select count(*) from public.spry_funnel_audit where target=original and action='implementation_order_canceled')<>1 then raise exception 'cancellation audit duplicated or missing'; end if;
 if not exists(select 1 from public.spry_orders where id=original and status='canceled' and blueprint_credit_order_id=blueprint) then raise exception 'credit history lost'; end if;
 insert into public.spry_orders(contact_id,kind,amount,proposal_revision) values(contact,'implementation',850000,3) returning id into replacement;
 if (select blueprint_credit_order_id from public.spry_orders where id=replacement) is distinct from blueprint then raise exception 'credit not reusable'; end if;
 if not public.spry_cancel_unattempted_implementation(original,workspace,buyer,email_address) then raise exception 'old order replay failed'; end if;
 if (select status from public.spry_orders where id=replacement)<>'pending' then raise exception 'old cancellation changed new order'; end if;
 rejected:=false;
 begin update public.spry_orders set status='pending' where id=original;
 exception when raise_exception then if sqlerrm<>'canceled order is terminal' then raise; end if; rejected:=true; end;
 if not rejected then raise exception 'canceled order reopened'; end if;
 rejected:=false;
 begin update public.spry_orders set amount=1000000 where id=replacement;
 exception when raise_exception then if sqlerrm<>'immutable order identity, amount, scope or credit' then raise; end if; rejected:=true; end;
 if not rejected then raise exception 'order amount mutated'; end if;
 rejected:=false;
 begin update public.spry_orders set proposal_revision=4 where id=replacement;
 exception when raise_exception then if sqlerrm<>'immutable order identity, amount, scope or credit' then raise; end if; rejected:=true; end;
 if not rejected then raise exception 'order scope mutated'; end if;
 -- A partial refund prevents even initial checkout preparation.
 insert into public.spry_financial_observations(order_id,intent_id,collected_cents,refunded_cents,dispute_state,currency)
 values(blueprint,'pi_fixture',150000,1,'none','usd');
 rejected:=false;
 begin update public.spry_orders set signed_checkout_attempt_at=now() where id=replacement;
 exception when raise_exception then if sqlerrm<>'credit refund or dispute requires reconciliation' then raise; end if; rejected:=true; end;
 if not rejected then raise exception 'partially refunded credit accepted'; end if;
 update public.spry_financial_observations set refunded_cents=0 where order_id=blueprint;
 update public.spry_orders set signed_checkout_attempt_at=now() where id=replacement;
 if public.spry_unattempted_implementation(replacement) or public.spry_cancel_unattempted_implementation(replacement,workspace,buyer,email_address) then raise exception 'provider-attempted order canceled'; end if;
 rejected:=false;
 begin update public.spry_orders set signed_checkout_attempt_at=null where id=replacement;
 exception when raise_exception then if sqlerrm<>'checkout attempt is immutable' then raise; end if; rejected:=true; end;
 if not rejected then raise exception 'provider attempt marker cleared'; end if;
end $$;
rollback;
