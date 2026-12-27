# Invoice request: what our side does (27 Dec 2026)

The site offers "Email us for an invoice" (`/for-department-heads#invoice`, both checkout pages, the FAQ). It opens an email to hello@wekeepyouspry.com with the subject `Invoice request: SPRY AI Blueprint` and five lines: company name and billing address; who the invoice goes to; PO number; who will answer the questions; when it is needed.

The page promises a reply within one business day saying how to pay.

## What works today

An order exists only when it is created and paid through checkout (Stripe Checkout; `functions/api/funnel/[[path]].js`). So the route that works end to end is:

1. The person who will answer the questions starts at `/blueprint` with their own work email, picks "My company", and enters the company's legal name and the PO number.
2. The company's card is entered on the Stripe payment page. The PO and company name are stored with the payment.
3. The Stripe webhook marks the order paid and the buyer opens it with that email.

Reply with those steps.

## The gap: a paid invoice cannot become an order

Money received outside checkout (a Stripe invoice, a bank transfer, a cheque) does not create or unlock any order. No code handles `invoice.paid`, and the founder console has no "record a payment" action. **Do not send an invoice until the delivery route below is decided.**

- The `SPRY-XXXXXX` codes are $100 referral codes. They do not make an order free.
- The only $0 route is the `TEST100` 100% discount (`server/blueprint-test-discount.mjs`). Live, it needs `SPRY_BLUEPRINT_TEST100_ENABLED`, `SPRY_BLUEPRINT_TEST100_LIVE_ENABLED` and `SPRY_BLUEPRINT_TEST100_PROMOTION_ID`. An order opened this way is recorded as complimentary: it shows $0, is left out of revenue, cannot be refunded in the app, and the same code works for anyone who has it while it is on. Using it for a paying company is an owner decision.

The lasting fix is a founder-only action that records an invoice payment against an order with its real amount and PO. It is payment code and is not built.
