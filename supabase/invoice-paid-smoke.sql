-- Rollback-only regression for invoice-paid.sql.
begin;
do $$
declare r jsonb; again jsonb; o public.spry_orders%rowtype; n integer;
 rec jsonb:='{"buying_for":"company","bill_to":"Invoice Smoke Co","po_number":"PO-1"}';
begin
 r:=public.spry_apply_invoice_payment('invoice-smoke@example.invalid','Invoice Smoke','in_smoke1','pi_smokeInvoice1',150000,rec,null);
 if r->>'status'<>'paid' or (r->>'opened')::boolean is not true or r->>'workspace' is null then raise exception 'invoice did not open the order: %',r; end if;
 select * into o from public.spry_orders where id=(r->>'order')::uuid;
 if o.status<>'paid' or o.amount<>150000 or o.stripe_payment_intent<>'pi_smokeInvoice1' or o.stripe_session is not null or o.paid_at is null or o.invoice_record->>'po_number'<>'PO-1' then raise exception 'order not recorded as paid'; end if;
 if not exists(select 1 from public.spry_assessments where client_id=(r->>'workspace')::uuid) then raise exception 'no assessment workspace'; end if;
 again:=public.spry_apply_invoice_payment('invoice-smoke@example.invalid','x','in_smoke1','pi_smokeInvoice1',150000,rec,null);
 if (again->>'opened')::boolean or again->>'order'<>r->>'order' then raise exception 'repeat did not return the same order'; end if;
 select count(*) into n from public.spry_orders where stripe_invoice='in_smoke1';
 if n<>1 then raise exception 'invoice opened % orders',n; end if;
 if coalesce(public.spry_apply_invoice_payment('other-smoke@example.invalid','x','in_smoke1','pi_smokeInvoice1',150000,rec,null)->>'refused','')<>'INVOICE_OTHER_EMAIL' then raise exception 'FAILED: one invoice served two people'; end if;
 if coalesce(public.spry_apply_invoice_payment('invoice-smoke@example.invalid','x','in_smoke2','pi_smokeInvoice2',150000,rec,null)->>'refused','')<>'INVOICE_ALREADY_HOLDS' then raise exception 'FAILED: a second paid order for one person'; end if;
 if coalesce(public.spry_apply_invoice_payment('third-smoke@example.invalid','x','in_smoke3','pi_smokeInvoice1',150000,rec,null)->>'refused','')<>'INVOICE_PAYMENT_USED' then raise exception 'FAILED: one payment opened two orders'; end if;
 if coalesce(public.spry_apply_invoice_payment('wrong-smoke@example.invalid','x','in_smoke4','pi_smokeInvoice4',100000,rec,null)->>'refused','')<>'INVOICE_INPUT' then raise exception 'FAILED: a wrong amount opened an order'; end if;
 -- A card checkout already started on the same email: only the exact session the server closed is replaced.
 insert into public.spry_contacts(email,name,source) values('pending-smoke@example.invalid','Pending','smoke');
 insert into public.spry_orders(contact_id,kind,amount,stripe_session) select id,'assessment',150000,'cs_live_invoiceSmoke' from public.spry_contacts where email='pending-smoke@example.invalid';
 if coalesce(public.spry_apply_invoice_payment('pending-smoke@example.invalid','x','in_smoke5','pi_smokeInvoice5',150000,rec,null)->>'refused','')<>'INVOICE_CHECKOUT_CHANGED' then raise exception 'FAILED: an unchecked card checkout was replaced'; end if;
 r:=public.spry_apply_invoice_payment('pending-smoke@example.invalid','x','in_smoke5','pi_smokeInvoice5',150000,rec,'cs_live_invoiceSmoke');
 select * into o from public.spry_orders where id=(r->>'order')::uuid;
 if o.status<>'paid' or o.stripe_session is not null or o.stripe_invoice<>'in_smoke5' then raise exception 'pending order was not the one paid'; end if;
 -- Two presses at the same instant: the database itself refuses a second order for one invoice.
 begin
  update public.spry_orders set stripe_invoice='in_smoke1' where stripe_invoice='in_smoke5';
  raise exception 'FAILED: two orders hold one invoice';
 exception when unique_violation then null;
 end;
 -- A refund after opening is filed against this order by the existing webhook function, found by its payment.
 perform public.spry_record_payment_exception('evt_invoiceSmoke','charge.refunded','ch_invoiceSmoke','pi_smokeInvoice5',null);
 if not exists(select 1 from public.spry_payment_exceptions where event_id='evt_invoiceSmoke' and order_id=o.id) then raise exception 'FAILED: a refund did not find the invoice order'; end if;
 if position('b.stripe_invoice is not null' in pg_get_functiondef('spry_private.wl_p4_paid(uuid,uuid)'::regprocedure))=0 then raise exception 'invoice Blueprint would not count as credit'; end if;
 if has_function_privilege('authenticated','public.spry_apply_invoice_payment(text,text,text,text,integer,jsonb,text)','execute') or has_function_privilege('anon','public.spry_apply_invoice_payment(text,text,text,text,integer,jsonb,text)','execute') then raise exception 'invoice payment callable outside the server'; end if;
end $$;
rollback;
