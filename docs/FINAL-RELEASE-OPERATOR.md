# WKYS launch increment — operator runbook

## 0. Launch release: payments, signing and email (her ruling 5 Dec 2026)

`scripts/activation/release-gates.mjs` decides what each `--apply` flag needs:

| Flags | Needs |
|---|---|
| `--disable-checkout`, `--disable-signing` (rollback) | nothing: a rollback always runs |
| `--migrate --configure --email-webhook --configure-live-payments --enable-runtime --publish-agreements --sandbox-checkout --sandbox-receipt=… --enable-checkout --enable-signing --db-smoke --scheduler --enforce-mfa --deploy` | her vaulted line `AUTHORIZE seq23/WKYS@<full main sha> LIVE payments signing email`: the sha must be current `main` on GitHub, checked out here with no uncommitted change, and its newest CI run green |
| `--enable-fulfillment`, `--configure-blueprint-models` (Blueprint reports and booking) | her words 19 Dec 2026, "change the gate": `--sim-evidence=<sim11-pass.json>` recording all 11 release buyer types passing the recorded-reply simulation on the commit checked out here; one or more `--real-evidence=<run folder>` holding at least 5 buyer types with a real-model Blueprint that passed and printed (a replay folder is refused); and her line `AUTHORIZE seq23/WKYS@<full main sha> BLUEPRINT reports` in the vault slot `SPRY_P0_BLUEPRINT_AUTHORIZATION`, checked like the launch line (this commit, current main, green CI). The legacy P0 bundle (`requireActivationEvidence`) stays in the repo, unused by this script |

A failed GitHub read is `AUTHORIZATION_UNVERIFIED_*`, never a pass. `--check` with launch flags prints `Owner authorization: PASS|BLOCKED <code>` and exits 1 until the line passes.

Order (each `--check` first, from a clean checkout of the authorized main):

```sh
npm run vault:set SPRY_P0_RELEASE_AUTHORIZATION   # in boss-os; her line
node scripts/activation/shared-wkys.mjs --check --migrate --configure --email-webhook --configure-live-payments --publish-agreements
node scripts/activation/shared-wkys.mjs --apply --migrate --configure --email-webhook --configure-live-payments --publish-agreements
node scripts/activation/shared-wkys.mjs --apply --enable-runtime --approved-release-validated --enable-signing --deploy
# one sandbox checkout + --sandbox-receipt=cs_test_… (Section 5), then:
node scripts/activation/shared-wkys.mjs --apply --enable-checkout --approved-release-validated --deploy
```

- `--configure` no longer writes an OpenAI key or `gpt-4.1-mini`; it writes `SPRY_PROVIDER_KEY_ENCRYPTION_SECRET` (vaulted as `SPRY_WKYS_PROVIDER_KEY_ENCRYPTION_SECRET`). Blueprints are routed by `--configure-blueprint-models` (Claude `claude-opus-5-5` writes, Gemini `gemini-3.1-pro-preview` checks; keys `ANTHROPIC_WKYS_API_KEY`, `GEMINI_WKYS_API_KEY`), a Blueprint-feature step. It also raises (never lowers) the database AI ceilings to $100 a rolling day and $60 per Blueprint, so only the We Keep You Spry Claude workspace's $100/month provider limit stops a runaway loop (her ruling 5 Dec 2026: writing is generous), and writes `SPRY_URGENT_ALERT_TO` (secret, from vault `BOSS_NOTIFY_TO`); without that address it refuses with `URGENT_ALERT_RECIPIENT_MISSING_BOSS_NOTIFY_TO`.
- Blueprint writing (`supabase/blueprint-generous-urgent.sql`, `server/ai-providers.mjs`): Claude writes at high effort, streamed, up to 64,000 output tokens; the Gemini check up to 16,000; a draft attempt's lease is 14 minutes and the scheduler's draft lane waits 14.5. A draft is tried at most 3 times (2 retries). A draft that fails, a queued draft 20 minutes late, or a paid submitted intake with no draft after 30 minutes queues one red `🔴 URGENT` email to `SPRY_URGENT_ALERT_TO` only (`server/blueprint-urgent.mjs`, notifications lane, every 5 minutes), saying which order, what failed and what to do. It does not depend on the founder notification settings. An alarm that cannot be sent stays queued; after 8 failed sends it is marked failed and the notifications lane reports `urgent_state: failed` (the cron run fails) on every tick until it is resolved.
- Blueprint checkout guard (her ruling 10 Dec 2026: never take $1,500 for a Blueprint production cannot write): before any Blueprint order row or Stripe session, `blueprintWriterReady` (`server/ai-providers.mjs`) runs the job's own `resolveModelRoute` for the writer (`blueprint_generation`) and the release reviewer (`independent_review`), plus the job's independence, no-Cloudflare and private client-text lane checks (a Gemini key counts only when it matches `SPRY_GEMINI_PAID_KEY_SHA256`, so checkout stays closed between the route rows landing and that secret going live). Any failure (no row, disabled, a key that will not decrypt, a database read that fails) keeps the purchase page's button disabled ("Online checkout opens shortly…", from `/api/funnel/terms` `checkout_enabled:false`) and refuses `/api/funnel/checkout` and `/direct-checkout` with 503 before any order or payment; the log line is `BLUEPRINT_WRITER_UNAVAILABLE <role> <status> <gate>`. Checkout opens when the configured routes and paid-key fingerprint pass the guard. Implementation checkout is not affected. Test: `scripts/blueprint-checkout-guard-test.mjs`.

  A readiness failure on `GET /api/health/writer` returns HTTP 503 with `stop: WRITER_ROUTE_NOT_READY` and fixed `gate` and `role` fields. The role is `BLUEPRINT_GENERATION` or `INDEPENDENT_REVIEW`. The daily writer check prints both fields when present.

  | Gate | Meaning |
  |---|---|
  | `ROUTE_UNSET` | The role has no usable configured or legacy route. |
  | `ROLE_DISABLED` | The configured role is disabled. |
  | `ROUTE_INVALID` | The route's provider, model, enabled flag or token rates are invalid. |
  | `KEY_UNREADABLE` | The provider key is missing or cannot be decrypted. |
  | `LANE_REFUSED` | The private client-text policy refused the route. For Gemini, check the paid-key fingerprint. |
  | `PROVIDER_PROHIBITED` | A Blueprint role points to Cloudflare. |
  | `REVIEWER_NOT_INDEPENDENT` | The reviewer uses the same provider and model as the writer. |
  | `CONFIG_UNREADABLE` | The readiness check failed while reading configuration, such as when the database request failed. |

- Customer promise: checkout, the post-payment page and the paid-order email say "Your Blueprint will be ready within 72 hours of receiving your intake answers" and that every Blueprint is reviewed by a senior member of our team before it reaches the client (her ruling 5 Dec 2026: team voice, never one person).
- `--publish-agreements` publishes version 1 of the SPRY AI Blueprint Agreement and the SPRY AI Transformation Statement of Work from `server/contract-library.mjs`, `counsel_reference` = her owner approval of 5 Dec 2026, counsel review pending, due 2027-01-04; then sets `checkout_terms_required`. It refuses if any version already exists.
- `--enable-signing` writes `SIGNWELL_WKYS_ENABLED=true`, `SIGNWELL_WKYS_TEST_MODE=false`, the vaulted `SIGNWELL_WKYS_API_KEY` (secret), `SIGNWELL_WKYS_DAILY_DOCUMENT_LIMIT` (`--signing-daily-limit=N`, default 5) and the private `spry-signatures` archive bucket. `SIGNWELL_WKYS_IMPLEMENTATION_APPROVED` is `true` only when the implementation agreement is published.
- `--deploy` sets the repo variables `SPRY_ACCEPTED_RELEASE_SHA` (her sha), `SPRY_FUNNEL_RELEASE_APPROVED=true`, `SPRY_RELEASE_SCOPE=launch` and dispatches `deploy.yml`. With scope `launch` the Stage A 15-item attestation is not required (it stays required for any other scope); the accepted sha must equal the deployed commit.
- Rollback: `--apply --disable-checkout --disable-signing` writes the off switches and redeploys the already-accepted main. If main has moved past the accepted sha it stops with `REDEPLOY_NEEDS_ACCEPTED_MAIN` (switches written, not yet live): re-promote the previous deployment in Cloudflare Pages.


Use the existing WKYS Supabase project and Cloudflare Pages account. This source is cumulative, not a patch. The operator already installed the three earlier additive migrations; do not reapply them. The outstanding `launch-completion.sql` adds lifecycle messages, founder template controls, a CRM-first inquiry outbox, source qualification and their service-role tables. It also updates the earlier education claim routine in place without deleting data. All new lifecycle templates default paused. The original education templates preserve their previous behavior and existing global consent gate. No direct Boss OS assessment orchestration is needed.

## 1. Local acceptance and new migration

From the extracted repository root, using Node 22:

```sh
npm run build
npm test
node scripts/activation/shared-wkys.mjs --check
node scripts/activation/shared-wkys.mjs --apply --migrate --db-smoke
```

Expect `portal=true funnel=true automation=true commercial=true launch=true hardening=true`, schema preflight PASS and `ROLLBACK_TESTS_PASSED`. The new smoke tests create synthetic database-only records and auth identities in a transaction, tests CRM outbox, consent, assessment/implementation credit, agreement acceptance and cross-tenant RLS, and rolls back. It is not a browser or actual provider test. If the management API or auth schema rejects the smoke, treat that as a named stop; do not bypass it. Existing production data must remain intact. Back up through approved infrastructure before applying any migration.

## 2. Configure only existing providers

```sh
node scripts/activation/shared-wkys.mjs --check --configure --email-webhook
node scripts/activation/shared-wkys.mjs --apply --configure --email-webhook
```

The script uses the existing vault, exact project/account identities and dedicated WKYS email key. It leaves checkout and runtime disabled initially, preserves existing Google form configuration and will refuse to reset already enabled runtime. No sandbox key is written to production. Newly vaulted keys must be classified through Boss OS's existing authority before public repo deployment; do not print or commit secrets. See `SHARED-INFRASTRUCTURE-RELEASE.md` for exact provider behavior and recovery.

## 3. Governed source release

Use the existing Repo Operator workflow for `seq23/WKYS`, exact baseline SHA, isolated task worktree, full CI and human merge gate. Preserve current search-loop changes made since this snapshot; do not overwrite newer remote search ledger files. The nested repository archive is the full source root; the private handoff is deliberately outside it. Do not force push or bypass `SPRY_FUNNEL_RELEASE_APPROVED`. Release approval remains an owner/CI gate, not proof of live application behavior. Configure disabled features first and deploy the reviewed SHA through the existing workflow. Confirm the exact deployed SHA and run:

```sh
node scripts/check-live.mjs https://wekeepyouspry.com
node scripts/activation/hosted-gates.mjs https://wekeepyouspry.com
```

Once the disabled build and database gates pass, use the documented owner attestation to enable nonpayment features and redeploy the same reviewed source. This is an operational enablement step, not a claim that hosted end-to-end acceptance already passed. Keep the database automation pause and checkout disabled while validating.

```sh
node scripts/activation/shared-wkys.mjs --check --enable-runtime
node scripts/activation/shared-wkys.mjs --apply --enable-runtime --approved-release-validated
# redeploy the reviewed SHA via the existing workflow
node scripts/activation/hosted-gates.mjs https://wekeepyouspry.com --runtime-enabled
```

## 4. Founder settings and scheduler

In the founder console configure the approved Google hosted appointment link, mailing address and agreement texts. Review and enable lifecycle templates individually; enable new lifecycle campaign master switch only after delivery tests. Global automation and email switches also control lifecycle delivery. Confirm the existing six education templates and suppression behavior. For sheet backup, the CRM is canonical and the existing Apps Script receives durable idempotent backup jobs. No Google API write credential or new spreadsheet is needed. The CSV importer remains available for actual historical records; do not import the two prior test records. It does not perform two-way sync. Use the founder outbox retry for exhausted Google backup attempts.

Run the documented scheduler command only after the hosted authorized tick endpoint is ready. It installs the dedicated Worker in the existing account and reads the cron schedule back:

```sh
node scripts/activation/shared-wkys.mjs --check --scheduler
node scripts/activation/shared-wkys.mjs --apply --scheduler
```

The scheduler processes a bounded unit per five-minute tick. Verify actual cron receipts and job outcomes, then unpause only approved workflows. Do not turn on marketing until confirmed opt-in, signed webhook delivery and unsubscribe tests pass. Research query discovery and automatic qualification are explicitly enabled by the founder. Qualification analyzes public search snippets and optional same-domain source evidence and is capped to ten claim attempts per rolling 24 hours; it does not verify budget, contact identity or outreach consent. Provider failures are visible; the operator must review ambiguous email sends rather than replay them blindly. The original assessment AI has founder-controlled pause and manual approval; configure the founder AI budget (default zero), exact approved model and conservative per-token cost ceilings before unpausing. The fifth migration `hostile-hardening.sql` introduces rolling 24-hour reservation enforcement; provider spend limits remain separate.

## 5. Payment testing and live release

```sh
node scripts/activation/shared-wkys.mjs --apply --sandbox-checkout
# Complete the test checkout; use the returned cs_test_ session ID.
node scripts/activation/shared-wkys.mjs --apply --sandbox-receipt=SESSION_ID
```

The sandbox receipt is intentionally isolated: it never creates a real order, client, invitation or entitlement. The database rollback tests exercise the business transitions independently. A single hosted sandbox checkout-to-real-portal test is not implemented because this release must never let test money grant real access in the shared project. For actual browser acceptance use a supervised approved test fixture workflow, separately identified and cleaned up; keep real checkout disabled. See private acceptance matrix for unproven gates. Do not call the app fully launch-ready until those gates pass.

Live Stripe requires a dedicated live key and approved account ID in the vault, both agreement versions, sandbox receipt and actual signed webhook/portal acceptance. Do not enable checkout prematurely. Use `SHARED-INFRASTRUCTURE-RELEASE.md` for `--configure-live-payments`, `--enable-checkout` and founder MFA enrollment/enforcement. Hosted SMTP invitation, cross-customer auth, actual model completion, report publication, payment event delivery, cron execution and real browser paths are all outstanding live proof. No real payment or refund is initiated by the activation script.

`GET /api/health/real-sale` reports `PASS` only when a qualifying live Stripe order has a Blueprint that was written and independently checked. The response names the qualifying order type in `proof`: `paid` for a paid live order or `test100` for the owner's live TEST100 order. Boss OS can read the result. The owner completes the TEST100 checkout.

`GET /api/health/checkout` (18 Dec 2026) says whether every product on sale can open a live Stripe checkout: the Blueprint and
the implementation (switches and a live Stripe key set) and the Stripe promotion codes buyers can type (GIFT150: live, active, right amount; CHARLESTON100 was retired 28 Dec 2026 and is no longer checked).
`200 OK`, or `503 BROKEN` with the failing ids and reason codes, or `503 UNKNOWN` when Stripe could not be read. `--disable-checkout`
writes `SPRY_CHECKOUT_ENABLED=false`, which answers OK with `closed:true`; a switch that is missing answers BROKEN. The production deploy ends with
`scripts/checkout-live-check.mjs`: `NAMED STOP [CHECKOUT_NOT_CONFIGURED]` (BROKEN) or `[CHECKOUT_UNKNOWN]` (not proven). It is read-only: two GETs at Stripe.

## Rollback and failure recovery

Pause automation in founder console; disable checkout before any payment incident. Re-promote the prior approved Pages deployment using the existing operator path. Retain additive schema unless an independently reviewed migration is required. Never delete customer records or alter prior paid entitlements to make a test pass. For a failed database step, inspect the exact project and error, reconcile the migration, then rerun only the relevant action. `--apply` without a concrete action now fails rather than returning a misleading successful zero-change receipt.

## Hardening acceptance
Run `python scripts/browser-acceptance.py` in a permitted Chromium environment after installing its documented dependencies. The review environment blocked browser navigation; no browser pass is claimed. Live database authorization and provider tests remain required. Weekly metrics are stored snapshots, not automatic owner email.
