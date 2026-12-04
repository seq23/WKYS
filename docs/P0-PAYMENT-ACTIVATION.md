# P0.2 — isolated payment and account activation acceptance

Scope: direct $1,500 Blueprint Checkout, declined payment, successful verified test payment, concurrent replay, local invitation, authenticated claim, private intake and tenant isolation. Source complete for this batch; actual provider acceptance is queued. No report generation, delivery, real appointments, historical credit disposition, production changes or release authorization.

## Prepare a disposable environment

1. Use the exact nested candidate archive and its private `CURRENT-SOURCE-MANIFEST.json`; extract to a fresh directory. Keep the outer bundle private. Use Node 22, `psql`, Docker, Supabase CLI and Stripe CLI. Do not load the shared WKYS provider vault or production credentials.
2. In a **separate new disposable directory**, run `supabase init` and configure the local `supabase/config.toml` auth `site_url` to `http://127.0.0.1:8788` and `additional_redirect_urls` to include `http://127.0.0.1:8788/client`. Keep local mail capture enabled (Mailpit); do not configure an external SMTP server. Use `supabase start` and `supabase status` to obtain actual loopback database/API/Mailpit addresses and local API keys. Do not link a hosted project. Stop if the local stack is not disposable, empty, or uses a real mailbox. No background workers or scheduler.
3. From the extracted candidate root, run `npm run build`, `npm test`, `node scripts/stage-a-db-acceptance.mjs --plan`. Set the database variables below, then run `node scripts/stage-a-db-acceptance.mjs --clean`. Require all 65 ordered schema files and 19 rollback fixtures to pass. Discard a failed database instead of reusing it.
4. Select a dedicated Stripe **test** account/profile in Stripe CLI; never use `--live`. In a separate terminal run `stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,payment_intent.payment_failed --forward-to http://127.0.0.1:8788/api/funnel/webhook`. Use the signing secret printed by that listener. It must belong to the same test account as the API key. No customer or live card data.

## Required environment

Set the following environment variables in the runner process, using local values from the disposable stack and Stripe test account. Supply secrets without recording them in shell history, receipts or source.

| Variable | Required value |
|---|---|
| WKYS_ACCEPTANCE_DB_URL | Direct loopback PostgreSQL URI, 127.0.0.1 with explicit port |
| WKYS_ACCEPTANCE_DB_CONFIRM | `DISPOSABLE:<actual host:port>/<actual database>` |
| WKYS_ACCEPTANCE_API_URL | Local Supabase HTTP origin, 127.0.0.1 with explicit port |
| WKYS_ACCEPTANCE_PUBLISHABLE_KEY | Local publishable or anon key |
| WKYS_ACCEPTANCE_SERVICE_KEY | Local service-role or secret key |
| WKYS_ACCEPTANCE_MAILPIT_URL | Local Mailpit HTTP origin, 127.0.0.1 with explicit port |
| WKYS_STRIPE_TEST_SECRET | Dedicated `sk_test_` API secret |
| WKYS_STRIPE_TEST_ACCOUNT_ID | Expected test account's `acct_` ID |
| WKYS_STRIPE_TEST_WEBHOOK_SECRET | `whsec_` from the running test listener |
| WKYS_ACCEPTANCE_LOCAL_STACK | `DISPOSABLE_LOCAL_SUPABASE_MAILPIT` |
| WKYS_ACCEPTANCE_SOURCE_SHA256 | Exact nested ZIP SHA-256 in current START-HERE |
| WKYS_ACCEPTANCE_SOURCE_ZIP | Absolute path to the nested ZIP |
| WKYS_ACCEPTANCE_SOURCE_MANIFEST | Absolute path to current source manifest JSON |

Run `node scripts/p0-local-payment-acceptance.mjs --plan` to verify the command contract, then `node scripts/p0-local-payment-acceptance.mjs --run`. The runner starts the local application. Follow the terminal instructions to enter Stripe's declined test card, then the successful test card in the same hosted test Checkout. Do not pay the separate unpaid session. The runner verifies real signed webhook and API evidence, replays the signed payload concurrently, captures the local invitation and verifies workspace authorization. It does not send email outside Mailpit or activate production. Allow up to 15 minutes for each manual test card step; a timeout is a failed test, not a pass.

Return the sanitized `.wkys-acceptance/payment-*.json` receipt, DB acceptance receipts, CLI versions, exact candidate digest and any safe failure information. Never include raw tokens, invite links, checkout URL, credentials, raw webhook bodies or mailbox contents. A pass requires actual exit zero and receipt state passed. Do not infer integrated purchase-to-delivery acceptance from this test. Stop the CLI listener; discard the dedicated local database, Auth and Mailpit state (check `supabase stop --help` for local cleanup options). The runner expires open unpaid test sessions; completed test transactions may remain in the dedicated test account as evidence. If cleanup fails, expire the affected unpaid test sessions in the test account only and record the exception. Do not modify any production system. The sandbox-specific SQL routines are derived from current source and installed only by this isolated runner; never include them in ordinary production migrations.

## Evidence boundaries

The production wrapper is a service-only additive migration. It preserves the existing payment and replay paths, and adds new-payment price, session and agreement binding. The isolated capability is in-process, not a deployment configuration flag. Unit tests mock provider readback; they do not prove actual Stripe, PostgreSQL, RLS, SMTP or browser execution. P0.3 adds intake-through-delivery source acceptance, P0.4 adds the role-diverse report evaluation, P0.5 consolidates receipts and activation configuration.
