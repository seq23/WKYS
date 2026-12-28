# WKYS shared infrastructure release — operator runbook

Repository `seq23/WKYS`. This cumulative source supersedes the separate-staging instructions in older runbooks. The owner chose the existing WKYS Supabase project and existing Pages project; no new account, database, or paid plan is required. The local vault is the only credential source. The already verified Resend domain and SMTP configuration are preserved. No provider write or remote deployment was performed while assembling this source. Read the private `wkys` brain locally before applying; do not copy its content or customer records into this public repository.

## Start here

From the exact extracted full source directory or approved local worktree:

```sh
node scripts/activation/shared-wkys.mjs --check
```

This probes the exact existing WKYS project (`lbjpyzdeialdzookrcyy`), Cloudflare Pages `wkys`, Resend domain, Stripe sandbox and schema presence (the Blueprint AI models are checked only with `--configure-blueprint-models`; see FINAL-RELEASE-OPERATOR.md section 0). It does not require a staging reference. `DEFERRED_NO_LIVE_KEY` does not block non-payment work. The default model is `gpt-4.1-mini`; use `--model=APPROVED_MODEL` if the vault account requires another model. Model lookup is not a successful model completion. This command makes provider reads only, including SELECT-only management queries. No private credentials are printed. `scripts/activation/providers.mjs --mail-only` retains the original email-only setup; all other invocations route to the new shared-project script.

## Source and migration release

Use the existing Repo Operator governed worktree/updater and exact-SHA CI path. Do not copy over unrelated local work or force push. Review the local private brain, back up production, and inspect the migration before applying. The new script targets only the known WKYS project. Existing base portal schemas must already be installed. It checks for each additive migration and applies only missing `funnel.sql`, `funnel-automation.sql`, and `commercial-operations.sql`; presence checks do not prove that an independently modified schema matches. A failed migration must be reconciled rather than blindly retried. No separate database creation.

```sh
node scripts/activation/shared-wkys.mjs --apply --migrate --db-smoke
```

The smoke test runs a synthetic assessment, nurture consent, hold/restoration and audit transaction with explicit ROLLBACK. It sends no messages, makes no Stripe calls and commits no synthetic contacts. A rollback-only smoke is not a full hosted RLS or browser test. The management API must support the transaction batch; if it rejects it, use the approved SQL operator. Confirm all original data and do the existing tenant RLS acceptance tests before enabling the funnel.

```sh
node scripts/activation/shared-wkys.mjs --apply --configure --email-webhook
```

This sets the new runtime bindings on the existing production Pages environment and configures an exact Resend webhook URL. Initial configuration leaves runtime flags false and will not overwrite an already enabled runtime. The existing SMTP and Google form configuration are not replaced. It creates a scoped WKYS sending key only if needed and saves it and the automation token in the existing vault. Vault classifications for newly added names must follow Boss OS rules (`RESEND_SEND__WKYS`, `SPRY_WKYS_AUTOMATION_TOKEN`, `RESEND_WKYS_WEBHOOK_SECRET`, later `STRIPE_WKYS_LIVE_WEBHOOK_SECRET`). No other repository is mutated by this script. The email webhook handler filters the sender domain and verifies Svix signatures. It needs the new approved code deployed and webhook receipt tests before enabling marketing. A signing key is never a browser binding. Keep the repository production approval gate until acceptance. If provider object creation succeeds but a later write fails, inspect that object rather than duplicating it.

After the exact approved build and its integration checks, prepare non-payment runtime configuration:

```sh
node scripts/activation/shared-wkys.mjs --apply --enable-runtime --approved-release-validated
```

The argument is the operator's attestation, not a substitute for actual tests. It sets funnel, automation and commercial flags true; checkout remains separately gated, the DB automation pause remains in force, and environment changes require the governed Pages redeployment. With checkout closed, public readiness profile and general inquiry capture can run without live Stripe. Verify contact capture, existing portal, founder console, tenant denial, authentication email and invitation delivery, report draft/review and publication. New features remain paused until founder settings are enabled.

## Sandbox and live payments

No test Stripe key is ever written to the production Pages runtime. Test Stripe Checkout uses the existing sandbox account without creating a contact, order, invitation or entitlement. The signed production webhook rejects non-live events. The separate sandbox receipt table only accepts test session IDs. The rollback smoke separately tests tier transitions. This is deliberately not an end-to-end hosted sandbox portal journey.

```sh
node scripts/activation/shared-wkys.mjs --apply --sandbox-checkout
```

Open the returned test checkout URL, use a Stripe test payment method, then record the returned `cs_test_...` session after success:

```sh
node scripts/activation/shared-wkys.mjs --apply --sandbox-receipt=SESSION_ID
```

This validates mode, marker, amount, currency and paid status directly with the sandbox API before recording the isolated receipt. It does not unlock a customer workspace. Live requires `STRIPE_WKYS_LIVE_RESTRICTED` (or `STRIPE_WKYS_LIVE_SECRET_KEY`) and the approved `STRIPE_WKYS_LIVE_ACCOUNT_ID`. Configure the live webhook with `--apply --configure-live-payments`; the script keeps checkout disabled. Existing webhook endpoints require their signing secret in the vault. The founder must publish the approved assessment and implementation terms and enable required terms. Use `--check --enable-checkout` after sandbox receipt and approved terms, followed only after real acceptance by `--apply --enable-checkout --approved-release-validated`. Redeploy through the established workflow. Verify live events, tier restrictions, exact credit and idempotency before real customers. No live charge or refund is issued by the script.

## Founder operations

- Commercial operations: consent-confirmed seven-touch education nurture, global enable/disable, daily send cap, signed bounce/complaint suppression, one-click unsubscribe and delivery job receipts. Enter a legitimate approved business mailing address. Emails require a confirmed subscription; historical inquiries do not imply opt-in. Other acquisition sequences and editable campaign content remain outside this increment. No cold outreach. Verify actual email delivery and opt-out before enabling.
- Technology evidence: approved public official pricing URLs via Firecrawl, hashes, freshness timestamps and literal observed price fragments. These are source observations, not a guaranteed current price catalog. The assessment draft receives fresh evidence and still requires founder verification of all quoted costs. Enable scheduled refresh or manually refresh a product.
- Public candidate discovery: founder sets an approved public-business search query, optionally enables daily Brave discovery, and reviews/dismisses candidate records. Search results are not verified contacts. No personal contact scraping, automatic outreach or fabricated identity.
- Agreements: publish exact approved version for each offer, then require acceptance before checkout. Acceptance stores immutable version reference, signer name/email, actor where authenticated, timestamp and proposal snapshot. Assessment acceptance is submitted before payment and is not an independently verified digital signature. Obtain legal review. No DocuSign subscription or third-party electronic signature service is configured.
- Booking: enter an existing Google Calendar appointment scheduling URL in founder settings. Paid customers with published reports see it in their portal. Google handles availability and appointment confirmation. No Google Calendar write OAuth credential, native in-portal slot booking, or appointment synchronization is provided by this increment.
- Finance: verified live PaymentIntent/charge observations, refund amount, fee if available, dispute state, conservative suspension for observed shortfalls/disputes, and optional restoration of system-created holds only when fresh verified observations support entitlement. Manual holds are not overridden. Defaults off. Test refund/dispute policy and restoration before enabling. This is not an accounting system, bank payout reconciliation, automatic refund issuance, or complete historical reconciliation.
- MFA: founder login exposes TOTP setup/verification. Enroll and prove hosted AAL2 login before using `--apply --enforce-mfa --founder-login-tested`. RLS and privileged gateway checks enforce the DB flag. The operator's login-tested flag is an attestation. Do not enable enforcement before the hosted enrollment succeeds; no recovery bypass is provided. Audit triggers record actor where available, table, target, operation, changed fields and timestamp; service actions can appear as service/database, and the existing explicit actor audit provides further context. Not full external event or before/after forensic history.
- Historical CRM: original Google Sheet was inspected and contained two test-like rows, which were not imported. `scripts/activation/import-inquiries.mjs` remains an idempotent private CSV importer. Keep actual data outside the public repo. Automated Google Sheets OAuth reconciliation remains pending; existing inquiry dual-write remains intact.

## Scheduler and Boss OS

Once the approved live automation endpoint returns a valid authorized processing receipt, run:

```sh
node scripts/activation/shared-wkys.mjs --apply --scheduler
```

This deploys the dedicated WKYS scheduler through its own script, sets the matching token, enables the five-minute Cron trigger and checks its configuration. Its source cron is empty until installed. Closure 05: deploy the updated Pages API first, then update the dedicated scheduler. Each trigger makes two independently authenticated requests: `automation/tick?lane=business` and `automation/notifications`. It processes at most one business job and one notification per trigger; each lane has its own result, and a failed lane does not prevent the other from executing. Confirm both receipts in Cloudflare logs and the founder dashboard. The legacy tick remains available for rollout compatibility. Do not run the CLI tick alongside the scheduled trigger as a routine second scheduler. A configured trigger alone is not proof of ongoing execution. Database automation pause does not disable the independent founder-notification lane; to pause notifications, disable the shared notification settings in Commercial operations, and to stop both lanes disable the scheduler or automation feature gate. To disable the trigger, use the exact dedicated worker through the approved Cloudflare operator; do not delete unrelated workers.

`node scripts/activation/boss-bridge.mjs --check` uses the existing local `duty-kit` helper to read the private brain without exporting it. `--apply` posts named Stripe/calendar readiness stops through the documented Boss OS Open Loops intake endpoint. This is an operational reporting bridge, not Boss OS agent execution or full multi-agent orchestration. The separate Boss OS repo is unchanged.

## Validation and remaining work

Local static and mock checks exercise website preservation, authorization gates, simulated provider responses and no-test-payment handling. No hosted migration, real RLS integration test, browser E2E, real live Stripe charge, new Resend webhook delivery, model completion, Firecrawl retrieval, Google calendar booking or live scheduler execution was performed in the container. Full external source verification, provider cost limits, comprehensive payment/payout ledger, automatic historical Sheets sync, all campaign sequences, native calendar OAuth, independent e-sign service, and Boss OS assessment agent execution remain incomplete. Actual contract text, live Stripe credentials/account ID, hosted booking setup, founder MFA enrollment, backup/restore and governed production release are activation prerequisites. This archive is not a production completion receipt.
