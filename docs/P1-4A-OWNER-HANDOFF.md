# WKYS — P1.4A source handoff / exact owner operations

Repository: `seq23/WKYS`. Cumulative source only; no deployment, provider writes, charges, commits, pushes or merges.

## Apply order (disposable environment only until external acceptance passes)

1. Extract the **nested** `WKYS-Repository.zip` into an isolated verified directory. Check `PRIVATE-HANDOFF/CURRENT-SOURCE-MANIFEST.json` in the outer archive before using source.
2. Install/confirm Node >=20, run `npm run build` and `node scripts/p1-4a-completion-test.mjs`. The provider/db/browser checks are **not proven** by these tests.
3. Review `supabase/p1-4a-founder-editorial.sql` AFTER `assessment-auto-publication.sql`; pause assessment workers, verify no assessment draft is running, drain leases before applying. This migration **intentionally fails** if workers are active, because an in-flight publication could bypass the editorial boundary. Use only isolated disposable Supabase/Postgres with explicit acceptance authorization; follow the existing migration controller in `scripts/activation/`.
4. Private `spry_blueprint_owners` starts EMPTY by design. After confirming the authenticated founding user, MFA and authorization, enrollment must be a conscious DB operation in isolated acceptance before exercising owner controls; never grant a customer owner access. Existing `spry_founders` is not sufficient by itself. Verify non-owner denial.
5. Founder dashboard (`founder.html`) uses existing login and MFA; the **Blueprint Review Center** appears after founder sign-in. Policy defaults to `MANUAL_ALL` / 65.00% margin (6500 bps). Owner may adjust margin, mode or global pause with reason and optimistic policy version. Lowering margin requires separate confirmation. Older approved snapshots stay immutable.
6. Open a private candidate, review 19-section source (financial section is server-generated), intake, research evidence, version history and conceptual previews. Editing saves an immutable *new* revision with a note; separately run independent QA after editing. Selective regeneration shows proposed differences, not automatic application. Hold/reject/resume use explicit owner reasons. Approve binds exact revision and QA receipt; release is separate, with a low-friction combined control. Direct old publish endpoint rejects.
7. The separate **private economics** pane accepts attributed owner evidence for all nine required categories. Use integer cents, dated source/quote, upper bound, confidence, owner and reason. Not applicable must be explicit (quantity zero); unknown is NOT a zero. Costs do not authorize a quote or payment. The conservative margin ceiling at 65% is $3,500.00 of attributable costs on $10,000.00 revenue. The $25,000+ Partnership route is review-only; no computed custom quotation is exposed to clients.
8. Revisions are private and cannot be downloaded by customer before transactionally guarded publication. Existing authenticated publication/exports remain for delivered work. Publication and notification delivery are separate stages. Verify exact notification event dedupe and retry in a disposable inbox.

## Rollback

In preproduction, pause workers and keep source/DB snapshots. Do NOT roll back publication protection by replaying the previous auto-publish function on a database containing pending candidates. Disable assessment jobs, preserve drafts and approval/cost audit data, then restore the pre-migration disposable database snapshot if necessary. Never destroy actual historical published customer records. For source rollback, restore the original nested ZIP from `PRIVATE-HANDOFF/ARCHIVE-P1-4A-PARTIAL-2026-12-01/WKYS-Repository-partial-original.zip`.

## Explicit unproven areas / release blockers

Real Postgres migration and RLS, all publication routes under real transactions, browser MFA and cross-tenant access, actual independent AI outputs, test Stripe purchase-to-private-draft, notices/outbox idempotency, rendered owner preview byte parity, owner-screened verified commercial eligibility, correction/supersession and optional manual retries are not proven by local source tests; see the outer `CURRENT-P1-4A-ACCEPTANCE.md` and `CURRENT-EXTERNAL-ACCEPTANCE-QUEUE.json`. Do not activate this source in production until those checks and remaining source gaps are resolved.

## P1.4A completion increment — corrections, independent proposal QA, and safe delivery retry (2026-12-01)

This section reflects the **actual new source** in the cumulative snapshot, not live deployment.

### Source-to-operator path

1. Start from the existing founder dashboard, authenticate as an enrolled **Blueprint owner** with the existing founder/MFA session. The existing founder role without an explicit `spry_blueprint_owners` row cannot perform owner mutations. Confirm non-owner receives a forbidden result on all new endpoints.
2. Under **Blueprint Review Center**, search and open a private pending candidate. Review exact intake, 19 canonical sections, report, research/evidence, private economics (owner only), version history, and the actual private PDF/PPTX/XLSX/ZIP/JSON derivatives. Compare historical versions with `admin/blueprints/revision` (owner-only, read-only).
3. Save edited structured fields as a NEW immutable private revision. Selective regeneration returns a proposed diff; apply requires a separate explicit edit. Re-QA requires two independently metered PASS receipts: `review_id` for the report, and distinct `proposal_review_id` for the derived advisory implementation proposal. A FAIL returns findings and cannot be bound or approved. A cost/scope/policy adjustment can invalidate the applicable approval.
4. Review under current policy. `approve` binds exact revision/report/export/proposal/QA/policy hashes; `release` is separate, and `approve_and_release` performs the two ordered actions for that exact revision. The SQL before-INSERT/UPDATE guard on `spry_assessment_publications` rejects legacy/manual/service publication that does not match the approved transaction. Fresh untouched AI candidates retain their original job-bound draft-review proof; they must still satisfy the editorial policy. Global pause and per-client hold block release.
5. To correct an ALREADY published Blueprint, open the **current published** revision and choose **Start correction** with a meaningful reason. `spry_blueprint_start_correction` records the original publication in immutable history and creates a separate private revision; the original customer copy continues to be served until the new revision independently passes both QA checks, is approved and released. Never edit the published row in place. Post-correction, review the new publication/hash and the old historical record; confirm only the new revision qualifies for the distinct `blueprint_ready:revision-N` lifecycle notification.
6. **Delivery retry** is permitted ONLY for an exact currently published revision. Enter a reason and reconcile delivery first. `spry_blueprint_retry_delivery` requeues the SAME lifecycle event key ONLY when there is no provider identifier, no previously bound provider payload and the previous job was failed/skipped (or never queued). Any uncertain, accepted, sent, delivered, bounced, or complained provider event must be reconciled manually; clicking retry cannot resend it. Do not claim a new email was sent merely because the queue state changed.
7. The customer-facing implementation route may show only the fixed Transformation package or Partnership starting at $25,000.00 and a scope reason. Internal cost evidence, ceiling, modeled custom quote, profitability and the proposal's unaccepted economic figures remain PRIVATE. Neither approval nor an advisory route enables checkout, signs a contract or spends provider funds.

### Verification in isolated disposable Postgres (NOT executed here)

Apply the approved historic SQL migrations in documented order, including `assessment-publication-binding.sql`, `assessment-auto-publication.sql`, and lastly `p1-4a-founder-editorial.sql`. With workers **paused and drained** and separate authorized owner/customer/non-owner sessions:

- Confirm initial 6500 basis points, MANUAL_ALL and an empty owner enrollment. Explicitly enroll a verified owner in `spry_blueprint_owners` only in the disposable acceptance database. Check RLS grants and `spry_private.founder_session_allowed()` failure for missing/expired MFA.
- Use synthetic, paid-and-authorized customer fixture for personal, business, multi_venture, combined, department, division, initiative, portfolio_company scopes; retain and read a legacy already published customer. Submit each fixture, run an independently reviewed draft under sandbox provider permissions, check it remains customer-invisible, then approve/release through founder controls. Assert the old direct `spry_publish_assessment_v2` path fails before approval even when invoked with service role.
- Confirm exact `spry_assessment_publications` INSERT and UPDATE trigger behavior, old job-bound draft-review approval, dual publication-review receipts for founder edits, hash/version/revision race rejection, stale policy and held-state rejection. Reopen published PDF, PPTX, ZIP, XLSX and JSON from customer and founder sides; compare report hashes and sections. No prepublication notice.
- Publish a synthetic baseline; start a correction. Assert customer continues to read prior publication and historical snapshot remains unchanged; new revision QA must be independently rerun. Release revised snapshot once and verify history contains both immutable revisions. Verify correction notice unique `blueprint_ready:revision-N` key, never a replay of `:once`, and that existing ordinary lifecycle kinds continue working.
- For delivery, test never-queued -> queued, failed-before-payload -> queued, skipped-before-payload -> queued (same key), and reject any provider ID or payload. Test double-click and retry after claim, signed provider webhook, suppression and ineligible recipient; verify no duplicate sends. Test existing published customer unaffected and no leakage of cost evidence into customer responses, exports, notices, public asset files or logs.
- Run actual browser acceptance with owner, customer, non-owner and cross-client identities, with XSS and concurrent stale-revision cases; preserve local outcomes in the outer PRIVATE-HANDOFF queue. A mocked local test is NOT this proof.

### Production restrictions

No production migration, real email, payment, AI provider call, database change, release, deploy, push or merge is authorized by this artifact. Real Postgres RLS/trigger/transaction behavior, provider reservations, browser session/MFA, PDF/PPTX rendered visual parity, and actual notification dispatch remain **UNPROVEN** until recorded in PRIVATE-HANDOFF.

## Acceptance-driven source correction — fail-closed commercial routing and approval invalidation

This source increment was performed against the **2026-12-01 P1.4A continuation cumulative ZIP** for `seq23/WKYS`; it is not a production deployment. The candidate is only eligible for release after a real disposable PostgreSQL migration, owner MFA/browser and outbox/provider acceptance run.

- **Commercial precedence:** unsafe/unsupported first; self-service second; invalid policy blocks; unresolved scope, authorization or dependencies require assessment; incomplete attributable cost evidence requires owner review; only then does substantial/enterprise complexity or cost above the exact $10,000 Transformation ceiling recommend a $25,000+ Partnership **for private review**, with the internal floor calculated from the same cost evidence. No internal custom quote is sent to customers. A potentially large opportunity with missing permissions or unknown costs is **not** declared Partnership-approved.
- **Corrections and approvals:** changing cost evidence or scope attestations on an *unpublished correction revision* invalidates that revision's existing approval **even if a prior customer publication exists**. Current published/releasing revisions are immutable for these operations; owner must start a correction revision. The publication trigger additionally matches the exact approval/report/export/proposal/research/review/policy bindings.
- **Conformance:** new negative tests cover unresolved substantial scope, missing conservative cost evidence, validated Partnership complexity, stale correction approval invalidation and exact publication hash bindings. Prior test fixtures expecting unqualified Partnership routing were updated to the approved policy. No existing service/product price was changed.

### Runnable local commands (no provider mutation)

```bash
npm run build
node scripts/p1-4a-completion-test.mjs
node scripts/p1-customization-proposal-test.mjs
node scripts/p1-decision-packet-test.mjs
npm test
```

### Disposable database acceptance — required, not executed here

1. Pause/drain the *isolated* assessment worker; apply all prerequisite migrations in the repository's actual migration order, then `supabase/p1-4a-founder-editorial.sql`. Keep the owner enrollment empty initially, then enroll only the verified synthetic owner. Preserve before/after DDL and RLS receipts.
2. Publish a synthetic, independently reviewed Blueprint through owner approval. Start a controlled correction. On **revision N+1**, approve, then change an attributed conservative cost input or scope attestation; assert the `spry_blueprint_approvals` row for N+1 is **deleted**, `state` returns to review, and release refuses without another approval. Assert the previously delivered version and historical hash are unchanged.
3. Attempt both mutations against the current **published** revision and while it is `releasing`; assert both fail with no private audit/customer mutation. Attempt an unauthorized customer token and cross-client revision; assert denial. Verify separate report/proposal review receipts and exact trigger rejection for forged/stale report, export, proposal or policy hashes.
4. For an enterprise-complexity synthetic opportunity, verify owner-safe recommendation is pending when **scope authority** or **a required cost category** is missing. Once all categories, dependencies and authorization are complete, verify Partnership review, correct conservative minimum revenue, and customer-safe projection contains **no** internal costs, margin, cents quote or rate evidence.
5. Reconcile delivery attempts: an old publication remains reachable while an unpublished correction waits, and no new notice is sent. Verify exact `blueprint_ready:revision-N` dedupe key, safe same-event-key retry before provider payload only, and denial after provider payload/ID or when send status is uncertain.
6. Capture exact SQL statements, assertions, exit status, synthetic fixture identities, timing and anonymized artifacts under the candidate-bound PRIVATE-HANDOFF acceptance queue. If a disposable DB, browser or provider is unavailable, leave status **NOT_EXECUTED / BLOCKED**, never PASS.

## P1.4A final source hardening and isolated acceptance boundary (2026-12-01)

**What changed in source:** The owner release and policy controls require an `aal2` authenticator session regardless of the older optional founder-MFA toggle. A new policy version transactionally revokes approvals on the current unaccepted candidates and returns approved candidates to founder review without draining holds or changing published customer copies. Hold/reject/resume revoke the previous approval and are appended to a private, immutable editorial decision log along with approval/release/correction events. Content, financial/research bindings and proposal bytes of existing Blueprint revisions cannot be updated after insertion; prior publication, decision history and policy versions have database update/delete guards. The founder queue now shows QA receipts, cost-category coverage, authorization attestation, approval, delivery and open exception status; authoritative commercial routing remains computed only on opening the exact revision with all private evidence.

**Private cost and paid-credit guarantee:** Implementation eligibility now requires all nine revision-bound cost categories with dated attributable evidence. The earlier fallback that accepted a plain in-memory unsourced `costs` map has been removed. The credited $8,500 upgrade balance is shown only when server-authoritatively verified `paid_blueprint` is true; a caller-supplied `blueprintAlreadyPaid` flag has no effect. Unresolved terms or $25,000+ Partnership must not produce an automatic custom customer quote or checkout.

**Repeatable independently metered QA:** The preexisting three-lifetime `publication_review` reservation cap stranded later edits because each candidate needs TWO independent reviews. The P1.4A migration replaces that function *after* the original migration with a bounded allowance of at most 6 publication-review reservations per assessment revision and 32 per workspace lifetime. The original budget semaphore, daily cost ceiling, lifetime reserved-cost ceiling, distinct receipts, explicit enrolled owner requirement and provider usage accounting remain unchanged. This is capacity for source behavior, **not** authorization to spend tokens or invoke external models in acceptance without sandbox approval.

**Disposable PostgreSQL catalog smoke (not production):** After the approved ordered migrations complete with workers paused/drained, locally run `node scripts/p1-4a-db-schema-acceptance.mjs --plan`. For a separate authorized isolated PostgreSQL instance set `WKYS_DISPOSABLE_DB_CONFIRMED=YES` and `WKYS_DISPOSABLE_DB_URI` to a local loopback PostgreSQL URL whose database name begins `wkys_` or `wkys-` and contains `test`, `disposable`, or `acceptance`. Then execute `node scripts/p1-4a-db-schema-acceptance.mjs --run`. Its subprocess uses `psql`, a read-only session and no migrations; it checks tables, RLS, triggers, initial policy, owner functions and notification-view binding. A catalog pass is NOT transactional/publication/MFA/provider acceptance and may not clear the other external queue tasks.

**Specific transaction exercises to retain:** Start a synthetic reviewed paid Blueprint; prove no publication, portal download, consultation email or booking notice before approval; verify `MANUAL_ALL`, `EXCEPTIONS_ONLY`, `AUTO_QA_PASS`, pause and per-client hold; double-click approval/release under concurrent roles; verify no delivery until exact commit. Make a correction, check old customer copy/history unchanged while private, two distinct QA receipts after edit and new publication after fresh approval. Hold/resume and policy change must invalidate any prior approval, with append-only audit rows. Test a stale source revision, changed financial/evidence binding, two different founders, AAL1, regular founder-not-owner, cross-tenant and direct service/manual publish. Repeat QA after changing a draft without bypassing the monetary budget. Reconcile original and revision-N delivery event keys with no provider-send uncertainty before retry. Capture actual SQL commands/statuses and HTTP/provider receipts under PRIVATE-HANDOFF only, with secrets removed.

**Evidence boundary:** The source-only test suite and new read-only preflight have no external connection. This container did not execute a PostgreSQL migration, approved owner MFA session, AI provider or email send. Chromium synthetic navigation remains blocked by host policy. These are release-blocking acceptance requirements, not source build blockers. Do not deploy, push, merge, issue invoices, send notices, access production or change any live provider to work around missing acceptance dependencies.

## P1.4A source-completion boundary — approval, regeneration, audit and acceptance (2026-12-01)

Source implementation has been completed without accessing production. The following controls are implemented in `supabase/p1-4a-founder-editorial.sql` and `server/blueprint-founder.mjs`, not just proposed:

1. **Economic and policy invalidation:** Updating a draft's private cost evidence or scope/authorization attestation deletes its approval AND clears its old Blueprint/proposal QA receipts; previously approved or ready candidates return to `needs_qa`. A new global policy version does the same for all currently unpublished candidates, leaving held/rejected records held/rejected and previously published customer records unchanged. Re-run both independent QA calls before approving or releasing again. An old QA receipt is not sufficient to bind the new route.
2. **Budgeted selective/full regeneration:** Owner-only `/regenerate` never calls the generic unrestricted generation path. It uses the existing provider reservation and usage-reconciliation ledger with `editorial_regeneration` purpose, a limit of **2 attempts per assessment revision** and **12 total per workspace**, plus existing per-workspace lifetime and daily dollar ceilings. These are reservation caps including failed attempts, not included free usage. Generated proposals remain read-only diffs until explicit founder `/edit`; no automatic changes or publishing.
3. **Immutable audit trail:** Cost evidence edits, reusable cost-rate edits, scope attestations, delivery retry attempts, editorial decisions, historical publications and policy versions all have audit/history records protected from UPDATE/DELETE by database triggers. Corrections create new records; they cannot rewrite historical receipts.
4. **Validated path:** The initial 65% target, nine-category cost evidence, private internal arithmetic and review-only $25,000+ Partnership recommendation remain source-enforced. No automatically computed custom quote is customer-visible or contract-authorized.

### Disposable-environment execution protocol (deferred to PRIVATE-HANDOFF)

After extracting and verifying the final repository source manifest:

```bash
npm run build
npm test
node scripts/p1-4a-completion-test.mjs
node scripts/p1-4a-source-invariants-test.mjs
node scripts/p1-4a-db-schema-acceptance.mjs --plan
```

For the **read-only schema smoke**, apply documented ordered migrations to a previously authorized, paused/drained LOCAL disposable `wkys_*test*` PostgreSQL/Supabase database, with the correct extensions and roles, then run:

```bash
WKYS_DISPOSABLE_DB_CONFIRMED=YES WKYS_DISPOSABLE_DB_URI='postgresql://LOCAL_TEST_USER:LOCAL_TEST_PASSWORD@127.0.0.1:5432/wkys_p14a_test' node scripts/p1-4a-db-schema-acceptance.mjs --run
```

The literal URI above is a command template. Supply real isolated TEST credentials locally; do not copy credentials into logs or artifacts. That smoke is **read-only** and is NOT transactional proof. Capture actual transaction, browser, MFA, cross-tenant, publication, notification-provider and legacy behavior with the exact candidate SHA and exit statuses under `PRIVATE-HANDOFF/CURRENT-EXTERNAL-ACCEPTANCE-QUEUE.json`. Never mark a queued item PASS merely because code exists or a catalog smoke passed. Release/deployment remains a separate gate.
