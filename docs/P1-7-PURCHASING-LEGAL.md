# WKYS P1.7 — Individual and corporate purchasing, legal terms and TEST100

**Source snapshot: 2026-12-01. Repository:** `seq23/WKYS`.
**Authority:** User-approved P1.7. Does not authorize provider transactions, production deployment, signatures or external emails.

## Full intended system / commercial boundaries

SPRY AI Blueprint ($1,500) is the hero, but not an obligatory purchase before an eligible direct $10,000 Transformation or owner-scoped $25,000+ Partnership. Blueprint can be implemented by the customer. Done-for-you implementation is separately scoped, tested, trained and handed over. Every vendor price, purchase and activation requires verified authority. A complimentary Blueprint is never paid revenue and never creates a $1,500 implementation credit.

## Implemented in source

1. Existing individual Blueprint purchase retains Stripe-hosted checkout, server-owned price, signed order/agreement receipt, reconciliation and private fulfillment. The published website contains the customer-readable Terms, Privacy Notice and Refund & Cancellation Policy, including a conspicuous affirmative Terms/refund checkbox at checkout.
2. A Blueprint-only `TEST100` discount field is validated server-side against a **specific owner-configured Stripe promotion code**, 100% for one purchase with expiry and no more than 25 redemptions. Stripe zero-dollar Checkout session is re-read and verified before a `comped` Blueprint workspace entitlement. Complimentary fulfillment cannot create payment, paid stats, refund or eligible Transformation credit.
3. Corporate purchasing: authenticated, verified-email request in the **existing client workspace** for each of the eight supported scopes and any of the three offers; durable private request table, owner-only MFA-gated founder review, immutable decision history, concurrency check. Neither inquiry nor founder discussion approval generates an invoice, price quote, subscription, entitlement, signature, or payment link.
4. The **21 existing contract-library kinds** have substantive, fully written standardized terms with no unresolved `{{...}}` tokens, blanks or example parties. Legal entity is Redwood Reserve Holdings LLC d/b/a Spry Labs, Wyoming LLC. Uniform **Tennessee law** / courts serving **Shelby County, Tennessee**, subject to mandatory rights. Contracts cover AI-advisory limits, cybersecurity incidents, allocation of responsibility, liability limits and exceptions, refunds, intellectual property, acceptance, training/ownership transfer, subcontracting, agency IP and incident notification.
5. Each customer-specific entity, signer, approved SOW/project scope, final custom fee and actual document version is **bound by the existing signed-order/versioned receipt system**. It is not fictionalized inside static forms. A form that requires an executed, reviewed scope cannot be turned into a valid standalone implementation commitment by a free inquiry. Existing counsel-approval receipt and body-hash checks still prevent unsigned draft publication.

## Terms that require genuine customer-specific execution, not placeholders

Parties must sign/accept through the existing verified agreement mechanism. A signed immutable order/SOW or accepted proposal must actually identify customer, scope, commercial terms, test criteria, access and deadlines. Without that object, the lawfully completed base terms **do not automatically authorize work**. This is an enforceable system boundary, not a template left to fill with fake facts.

## Environment-dependent acceptance in PRIVATE-HANDOFF

- On isolated disposable Postgres (never production), apply migrations in source order including `supabase/p1-7-blueprint-test100.sql`, then `supabase/p1-7-corporate-procurement.sql`, using a paused/drained job system. Execute `psql "$DISPOSABLE_DB_URI" -v ON_ERROR_STOP=1 -f supabase/p1-7-blueprint-test100.sql` and then the corporate migration. Check `pg_policies`, grants, owner MFA, duplicate requests, stale revisions and forged tenant IDs. **Never run these against production.**
- On dedicated Stripe **test mode** (and only with permission), create a TEST100 promotion that is active, 100% once, capped at 25 uses and expires. Set `SPRY_BLUEPRINT_TEST100_ENABLED=true` and `SPRY_BLUEPRINT_TEST100_PROMOTION_ID` only in isolated configuration; test zero-dollar verified completed Checkout and `comped` entitlement, wrong email, wrong order, replay and no upgrade credit. Promotion is not automatically created or spent by this source artifact.
- With disposable Auth, test a verified purchaser and a new verified corporate requester, request/read only the own records, founder MFA review and historical audit, plus anonymous, another-user, service-role misuse, stale review, suppressed duplicate and no automatic invoice/quote. Re-test public consent checkbox, refund terms, legal copy and main purchase-to-delivery journey.
- All unexecuted provider/browser/database cases retain their release blocking status for production, not for source implementation. No live activation occurs here.

## Approval and legal enforceability boundary

These are **substantive standard form drafts** with no textual placeholders, but **no attorney review is represented as completed**. Tennessee choice-of-law, venue, liability limitations, consumer protections, contractor restrictions and privacy duties require appropriate professional review for the actual customer/agency jurisdictions and facts. Founder agreement publication still requires a valid counsel reference; checking a box in a test is not equivalent to legal approval or a genuine signature.

## Exclusions / next milestone

No automatic invoice issuing or payment capture in corporate inquiry, no automatic custom Partnership quote, no production enablement, no waived legal obligations, no new application generation system. P1.8 samples/diagnostics remains next source phase after P1.7. B6.2 and P2–P4 remain separately governed.
