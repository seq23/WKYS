# End-to-end payment proof: what runs where

Stripe TEST mode only. Never a live key, never a real card, never a hosted Supabase project.

## CI (`.github/workflows/ci.yml`, job `e2e`), every push

`node scripts/p0-local-payment-acceptance.mjs --run --api-pay` on a disposable local Supabase + Mailpit:

- the app creates its real `cs_test_` Checkout Session ($1,500 Blueprint); the harness reads it back from the Stripe TEST API;
- `scripts/e2e/stripe-api-pay.mjs` pays that same session through Stripe's `payment_pages` confirm API, the calls the
  official Stripe CLI fixture `stripe trigger checkout.session.completed` makes: first the declined test card
  (`tok_chargeDeclined`, Stripe answers 402 `card_declined`), then, only after the decline webhook has arrived, `tok_visa`;
- Stripe sends the real signed webhooks through `stripe listen` to the local app;
- the genuine signed event, altered after signing (body, or signature), is refused 400 and changes nothing;
- the genuine TEST event, correctly signed, sent to the production handler is refused 400 (`Live payment events only.`).

## Mac recorded proof (hosted page, typed card)

`node scripts/p0-local-payment-acceptance.mjs --run --browser` drives the real hosted Checkout page with Playwright.
It runs on the Mac, not CI: on GitHub runners Stripe's bot layer never starts hCaptcha or confirm after Pay (5 of 6 runs
red on 4 Dec 2026, identical page state to green runs; evidence in the task notes). The run's receipt summary is kept
outside the repo with the task notes; media is deleted once summarised.

## TEST-mode upgrade and direct orders

TEST-mode payment of the $8,500 credited upgrade and the $10,000 direct order is accepted only by the in-process
local acceptance capability (`server/checkout-mode.mjs`), never by an environment variable. Any other env object,
including a copy of the acceptance env or one with a switch missing, is production and refuses TEST events and TEST
keys. Proven by `scripts/upgrade-test-mode-test.mjs` (part of `npm test`).
