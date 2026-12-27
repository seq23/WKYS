# A company pays for the Blueprint by Stripe invoice

For a company that cannot pay by card. The invoice is sent and paid in Stripe. One founder action then opens the order
exactly like a card order: same workspace, same sign-in email, recorded as paid money (never complimentary).

## Turn it on (once)

1. Apply `supabase/invoice-paid.sql` to the database (it only adds two columns and one function). `supabase/invoice-paid-smoke.sql` checks it and rolls itself back.
2. The live Stripe key the site uses must be allowed to **read** Invoices, PaymentIntents and Charges (it already reads and expires Checkout Sessions). If it cannot, the action says "Could not check Stripe" and opens nothing.
3. Set `SPRY_INVOICE_PAID_ENABLED` to `true` on the Pages project. It is off unless it is exactly `true`. Off, the form is not shown and the action answers 404.

## Each invoice

1. In Stripe (live mode), create a one-time invoice:
   - customer name: the company's legal name;
   - customer billing address: in the United States (set the country before finalizing);
   - one line, the SPRY AI Blueprint, **exactly $1,500 USD**: no tax, no discount, no extra lines that change the total;
   - in the memo, paste the line from **Purchase agreement to send with an invoice** on the founder screen (Commercial operations). Its button downloads the current agreement as a PDF: email that to the buyer with the invoice, because Stripe cannot attach files;
   - put their PO number on it if they gave one.
2. Send it and wait until Stripe shows it as **Paid**. A bank transfer can take days. "Open" is not paid.
   Do not use "Mark as paid" for money received outside Stripe: the action refuses it, because Stripe holds no payment it could check or refund.
3. Founder screen, sign in with the second factor, **Commercial operations**, open **Invoice paid**.
4. Enter the invoice ID (starts with `in_`, in the invoice's page address in Stripe), the buyer's email (the person who will use the Blueprint, not accounts payable), their name, the PO number and whether it is bought for their company or a portfolio company.
5. Press **Check with Stripe**. Read the company, the billed-to address and the invoice line: if this is not the invoice you mean, press Cancel. OK opens the order.
6. The buyer gets the same sign-in email as a card buyer. Pressing again for the same invoice and email changes nothing.

## What it refuses, and what to do

| It says | Do this |
|---|---|
| Not paid, or not exactly $1,500 | Wait for payment, or void it in Stripe and send a correct one. |
| Marked paid outside Stripe, or paid in parts | Refund or reverse it, and have them pay one Stripe invoice in full. |
| Credit note, refunded or disputed | Nothing opens for this invoice. |
| Billed outside the United States | Not sold outside the US. Refund it. |
| Could not check Stripe | Nothing was opened. Try again; check the key's read permissions if it repeats. |
| That buyer already has a Blueprint order | They already have one. Refund the invoice, or open it under the other person's work email. |
| A discounted checkout is waiting for this email | Refund the invoice, or use a different work email for the buyer. |
| A card checkout on this email is being or has been paid | Look in Stripe: if the card payment went through, refund the invoice. |

A card checkout the buyer had started but not paid is closed by the action first, so they cannot pay twice.

## Refunds and disputes

Refund in Stripe (the invoice's payment) as for a card order. The existing Stripe webhook files the refund or dispute against
the order under **Payment exceptions** on the founder screen, and reconciliation reads it from Stripe by its payment.
As with a card order, **access does not end by itself**: review the exception and decide there.

## Not counted elsewhere

The conversion, unit-economics and health reports count card checkouts only, so an invoice sale is not in them.
Order lists, refunds, reconciliation and the founder's daily mail treat it as a paid order.
