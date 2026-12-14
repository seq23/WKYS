# WKYS P0.5 — isolated commercial acceptance and release boundary

Repository `seq23/WKYS`. Source candidate only. This milestone covers the $1,500 Blueprint purchase through private delivery and included 45-minute consultation. P1–P4 and deferred B6.2 are not implemented here. No production mutation, live cards, real customers, real inbox messages or real customer appointments are authorized. The private handoff records the newly approved P1 audience expansion; no new offer or price is launched.

## 1. Prepare one private evidence package

Use Node 22, Python 3, Playwright/Chromium, psql, local disposable Supabase/Auth/Mailpit (no SMTP relay), Stripe CLI and dedicated bounded OpenAI/Firecrawl projects. Read P0-PAYMENT-ACTIVATION.md, P0-FULFILLMENT.md and P0-QUALITY.md. Actual provider tests may cost money; obtain separate authorization and conservative rates/caps, including provider-side limits. Never load the production vault in isolated tests. Retain every attempt and provider usage record. Extract the exact nested repository archive in an isolated workspace. Set `WKYS_ACCEPTANCE_SOURCE_SHA256` to the nested archive digest, `WKYS_ACCEPTANCE_SOURCE_ZIP` to its path, and `WKYS_ACCEPTANCE_SOURCE_MANIFEST` to its private manifest path. Run `npm run build`, `npm test`, `node scripts/p0-consolidated-acceptance.mjs --candidate` and `node scripts/p0-consolidated-acceptance.mjs --plan`. Candidate verification checks exact nested ZIP hash, all archived file bytes and extracted manifest files; Python standard library is used for ZIP verification.

Create a new private evidence directory outside the source tree and set `EVIDENCE_ROOT` to its absolute path. Create `suite/`, `reviews/`, `resend/`, `cal/`, `attempts/` inside it. Do not create `db/` and `browser/` beforehand; collectors create new directories. Never overwrite failed evidence; move failed directories into private attempts storage. Commands below are individual operations with prerequisites, not a shell script to run blindly.

## 2. E1 database and E2 browser/payment

For the first fresh disposable stack set `WKYS_ACCEPTANCE_DB_URL` and `WKYS_ACCEPTANCE_DB_CONFIRM=DISPOSABLE:<host[:port]>/<database>` as documented in P0-ACCEPTANCE.md. Run:

```sh
node scripts/p0-consolidated-acceptance.mjs --collect-db "$EVIDENCE_ROOT/db"
```

This executes all 66 ordered migrations and 20 rollback fixtures using the existing guarded SQL runner, capturing candidate-bound receipts and redacted private logs. Failure: retain receipt, discard failed clean stack, resolve source defect before approved rerun. Use `node scripts/stage-a-db-acceptance.mjs --clean` once per subsequent fresh stack, retaining all receipts. The clean DB test alone does not prove concurrency.

Install Python Playwright/Chromium in an isolated virtual environment. From the built source run:

```sh
node scripts/p0-consolidated-acceptance.mjs --collect-browser "$EVIDENCE_ROOT/browser"
```

If localhost navigation fails, preserve failed directory separately, then run `node scripts/p0-consolidated-acceptance.mjs --collect-browser "$EVIDENCE_ROOT/browser" --intercept`. Both paths execute Chromium with synthetic HTTP fixtures only; passing requires actual successful execution. No substitute static inspection.

Use the exact Stripe CLI forwarding command and all base, AI and research environment variables in the P0.2–P0.4 runbooks. For the buyer-owner integrated run additionally set `WKYS_ACCEPTANCE_DELIVERY_APPROVAL=LOCAL_SINK_NO_RELAY_NO_BOOKINGS` only after confirming the disposable stack has no external SMTP relay. Run:

```sh
node scripts/p0-local-payment-acceptance.mjs --run --fulfillment --profile buyer-owner --delivery
```

Follow the runner's declined and successful Stripe TEST card sequence, never a live card. This reuses real isolated payment, account claim, concurrent payment/intake/worker operations, bounded AI generation and catalog research, exact review binding, one publication and private exports. The test enables only the Blueprint-ready template in the disposable DB, exercises pause/authorization and both real scheduler lane implementations over loopback, captures one ready email in Mailpit and verifies signed synthetic email replay. It exercises synthetic signed Cal creation/reschedule/cancel, replay, binding to the paid published workspace and negative tenant access. It does not contact Resend or Cal.com in this local delivery lane. Never visit the synthetic Cal URL. Retain receipt and quality directory, stop CLI/workers, discard isolated database/Auth/mailbox after the run. No actual hosted Cron proof.

## 3. E3 eleven actual AI reports

The buyer-owner run, one of the eleven, also proves local delivery; the release suite is her eleven buyer types (`releaseProfiles` in scripts/activation/p0-quality-profiles.mjs, her ruling 10 Dec 2026), each run with `--profile buyer-<type>` in a fresh disposable stack as in P0-QUALITY.md; do not repeat a separate Stripe journey when integrated evidence suffices. Preserve exactly eleven selected `payment-<runId>.json` receipts with adjacent `quality-<runId>/` directories in `suite/`. Retain other runs and caps in `attempts/`. Use the existing `node scripts/p0-quality-acceptance.mjs --prepare "$RECEIPT_PATH" "$WKYS_ACCEPTANCE_SOURCE_SHA256" "$REVIEW_PATH"` for each selected receipt; an independent qualified reviewer must complete all seven criteria with exact excerpts and substantive observations. Store the eleven completed forms under `reviews/`. All reports must individually score 14/14; no critical findings. The existing quality CLI can be used independently for diagnostics. The consolidated verifier reconstructs and rechecks the actual report evidence, not just the prior summary. `APPROVED_SELECTED_RUNS_MICROUSD` is the approved spending allowance remaining for selected runs after all other attempt caps. Retain actual provider account usage/billing records. Reservations are not provider invoices. One-time milestone review is not routine founder approval of customer reports.

## 4. E4 provider-specific acceptance

Local delivery logic is distinct from actual provider evidence. Use dedicated test accounts only after separate provider test authorization. The provider script does not create appointments. Do not use production calendar, real recipients/attendees, or customer service obligations. Use controlled private capture of exact provider request raw body, original signature headers, and actual receive timestamp; save each envelope as JSON with `raw` (string, exact original body), `headers` (object), `receivedAt` (ISO timestamp). Never include signing secrets in files. Do not modify provider callback payloads to pass tests.

### Resend simulated test address

Set `WKYS_ACCEPTANCE_RESEND_APPROVAL=DEDICATED_TEST_ADDRESS_ONLY`, `WKYS_ACCEPTANCE_RESEND_KEY`, `WKYS_ACCEPTANCE_RESEND_FROM` (dedicated verified bare address, not WKYS production domain), `WKYS_ACCEPTANCE_RESEND_WEBHOOK_SECRET` (dedicated test webhook signing secret). The only allowed recipient is `delivered@resend.dev`, a provider simulated delivery address, not a real inbox. Configure the dedicated provider webhook before sending. Collect actual `email.delivered` callback with original `svix-id`, `svix-timestamp`, `svix-signature` into `resend/delivered.json`; retain actual redacted dashboard log identifying test message ID and event in `resend/provider.log`.

```sh
node scripts/p0-provider-acceptance.mjs --resend-send "$EVIDENCE_ROOT/resend/send.json"
node scripts/p0-provider-acceptance.mjs --resend-verify "$EVIDENCE_ROOT/resend/send.json" "$EVIDENCE_ROOT/resend/delivered.json" "$EVIDENCE_ROOT/resend/provider.log" "$EVIDENCE_ROOT/resend/receipt.json"
```

The sender first writes a private attempt receipt, does not auto-retry ambiguous sends, and refuses alternate recipients. The verifier checks actual API readback (`last_event=delivered`), signed callback and matching test IDs. Stop on ambiguous or mismatched result; retain evidence, revoke temporary credentials and remove test-only webhook with authorization. No live customer email.

### Cal.com test calendar

Only a separately authorized operator may exercise a dedicated isolated 45-minute test strategy event type on a controlled test calendar, with synthetic attendee identity and no real customer obligation. Configure dedicated signed test webhook, capture actual create/reschedule/cancel callbacks into `cal/created.json`, `cal/rescheduled.json`, `cal/cancelled.json` with original `X-Cal-Signature-256`. Cancel the test booking; retain provider log identifying both booking UIDs and cancellation in `cal/provider.log`. Configure `WKYS_ACCEPTANCE_CAL_APPROVAL=DEDICATED_TEST_CALENDAR_ONLY_NO_CUSTOMERS`, `WKYS_ACCEPTANCE_CAL_WEBHOOK_SECRET`, `WKYS_ACCEPTANCE_CAL_STRATEGY_SLUG`, `WKYS_ACCEPTANCE_CAL_PRESALES_SLUG` (distinct), `WKYS_ACCEPTANCE_CAL_TEST_EMAIL` (controlled test attendee).

```sh
node scripts/p0-provider-acceptance.mjs --cal-verify "$EVIDENCE_ROOT/cal/created.json" "$EVIDENCE_ROOT/cal/rescheduled.json" "$EVIDENCE_ROOT/cal/cancelled.json" "$EVIDENCE_ROOT/cal/provider.log" "$EVIDENCE_ROOT/cal/receipt.json"
```

The script uses existing application signature and event parser, checks strategy slug, 45-minute duration, attendee, event order, predecessor and cancellation. It does not directly create or read back provider bookings. Independent review of actual provider dashboard evidence is required. If actual callbacks differ from source contract, diagnose/remediate rather than fabricate a receipt. Clean up test-only calendar/webhook under separate authorization. Hosted Cron, real inbox delivery and real customer booking remain unproven.

## 5. Consolidated decision

Create `operator-review.json` in evidence root only after the actual authorized operator independently inspects all provider logs, attempt and budget records, candidate and cleanup. Required fields: `repository` (`seq23/WKYS`), `sourceSha256`, `sourceManifestSha256` from candidate, `productionChanges` (false), `operator` (actual identifier), `reviewedAt` (ISO timestamp), `verifiedProviderProvenance`, `dedicatedTestAccounts`, `allAttemptsDisclosed`, `spendingAuthorized`, `testCalendarCancelled`, `noLiveCardsOrCustomers`, `noProductionMutation` (true only when verified), `approvedTotalMicrousd` (actual authorized total), `otherAttempts` (array of `runId`, `state` failed or excluded_passed, `receiptSha256`, `approvedMicrousd` for each nonselected run), `resendReceiptSha256`, `calReceiptSha256` (actual receipt hashes), `ownerDeliveryRunId`, `selectedRunIds` (the eleven actual run IDs). Preserve supporting raw records privately. Never prefill approvals or invent evidence. Set `MILESTONE_JSON` to a new private path outside source; run:

```sh
node scripts/p0-consolidated-acceptance.mjs --verify "$EVIDENCE_ROOT" "$APPROVED_SELECTED_RUNS_MICROUSD" "$MILESTONE_JSON"
```

Success requires exact candidate and underlying DB/browser logs, eleven integrated actual report evidence bundles and reviews, owner local delivery, actual provider-test evidence and operator provenance/spend attestation. Missing, altered, stale, duplicated, over-budget or failed evidence causes nonzero exit. `milestoneEvidenceComplete` only describes the supplied isolated evidence; `releaseAuthorized` remains false. The verifier cannot independently prove provenance of human-provided files, billing or calendar logs. No production activation. Source work can continue before external execution.

## 6. Production activation boundary — not approved now

Existing `scripts/activation/shared-wkys.mjs --check` remains read-only. All `--apply` operations now require exact consolidated evidence and separate owner authorization before any shared vault/provider access. This includes migrations/configuration, webhooks, scheduling and enabling runtime/checkout. This is an additional gate, not a replacement for per-action checks, exact-commit protected CI acceptance or the human merge gate. Old unqualified `npm run providers:apply` must fail closed. Only after separate owner authorization and review supply `--approved-release-validated --p0-evidence-dir=<actual-private-directory> --p0-selected-cap=<actual-approved-cap>` and `SPRY_P0_BLUEPRINT_AUTHORIZATION=AUTHORIZE seq23/WKYS:<exact-nested-source-digest>` (its own vault slot; `SPRY_P0_RELEASE_AUTHORIZATION` holds the launch line) together with the candidate variables to the appropriate existing approved action. Authorization is not minted by the offline verifier; the explicit value represents the owner's separate decision, not a cryptographic signature. No live config/write/merge/deploy was performed. Preserve current disabled flags, paused scheduler and marketing; no B6.2 or direct-upgrade expansion. Authorized hosted activation must separately verify runtime and scheduler and exact CI/deployment evidence. Do not use isolated reset/cleanup commands against production.

## 7. Return

Return nested ZIP/manifest hashes, DB/browser logs and receipts, eleven report bundles and independent review forms, local delivery and provider evidence (signed callbacks, no secrets), actual provider usage/attempts and operator review, milestone JSON, environment versions, failures and cleanup. Keep all evidence private. Use existing Repo Operator project, verify exact origin and frozen baseline; apply nested archive through governed updater and stop at human merge gate. Report SOURCE, LOCAL, EXTERNAL and RELEASE separately. The approved personal/solopreneur/multi-venture audience expands P1, not P0 pricing or production authority.
