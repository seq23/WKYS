# Invoice request: what our side does (27 Dec 2026)

The site offers "Email us for an invoice" (`/for-department-heads#invoice`, both checkout pages, the FAQ). It opens an email to hello@wekeepyouspry.com with the subject `Invoice request: SPRY AI Blueprint` and five lines: company name and billing address; who the invoice goes to; PO number; who will answer the questions; when it is needed.

The page promises a reply within one business day saying how to pay.

## What to reply

1. **Can they pay by card?** That is the fastest: the person who will answer the questions starts at `/blueprint` with their own work email, picks "My company", and enters the company's legal name and the PO number. The company's card is entered on the Stripe payment page and the Blueprint opens right away.
2. **They need an invoice:** send a Stripe invoice and, once Stripe shows it as Paid, open the order. Every step, and what to do when something is off, is in `docs/INVOICE-PAID.md`. A bank transfer can take days, so tell them the Blueprint opens when the payment arrives.

Before sending the first invoice, check that the "Invoice paid" form shows on the founder screen (`SPRY_INVOICE_PAID_ENABLED`). If it does not, a paid invoice cannot open an order yet: offer the card route.
