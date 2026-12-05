# WKYS launch increment — operator runbook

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

## Rollback and failure recovery

Pause automation in founder console; disable checkout before any payment incident. Re-promote the prior approved Pages deployment using the existing operator path. Retain additive schema unless an independently reviewed migration is required. Never delete customer records or alter prior paid entitlements to make a test pass. For a failed database step, inspect the exact project and error, reconcile the migration, then rerun only the relevant action. `--apply` without a concrete action now fails rather than returning a misleading successful zero-change receipt.

## Hardening acceptance
Run `python scripts/browser-acceptance.py` in a permitted Chromium environment after installing its documented dependencies. The review environment blocked browser navigation; no browser pass is claimed. Live database authorization and provider tests remain required. Weekly metrics are stored snapshots, not automatic owner email.
