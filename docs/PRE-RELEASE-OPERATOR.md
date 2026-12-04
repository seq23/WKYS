# WKYS — pre-release corrective candidate (2026-12-02)

This guide supersedes previous handoff instructions for release sequencing, not historical commercial agreements or migration history. The candidate is for isolated local validation, not authorized production activation. All P0–P4 source paths remain. See PRIVATE-HANDOFF for exact source hashes, actual test receipts and the full prior audit. No production action was taken.

## Audit disposition (A01–A20)

| Finding | Source treatment | Remaining evidence or limitation |
|---|---|---|
| A01 customer route | Recipient notices use `/client`, never public `/portal`; regression asserts route. | Verify all real links, checkout and password recovery in browser; not all routes centralized. |
| A02 deposit sequencing | Require exact paid deposit before QA; owner recovery for erroneous prior QA when no active final invoice/publication. | Zero/100% deposits, recovery, concurrent payment and QA in disposable DB. |
| A03 declined/revoked assignments | Retire binding only on unstarted, liability-free project, preserve history, free eligible order for new partner. | Owner attests no liability; partial work or paid deposit requires manual settlement and controlled reassignment; no automatic mid-project transfer. |
| A04 payment holds | Shared durable entitlement checks for partner work and recipient lookup; fresh reconciliation still required for financial authorization. | Test disputes, partial/full refunds, credited Blueprint holds, restore, concurrency and signed-link expiry. Existing signed URLs may remain usable until expiry. |
| A05 direct RPC bypass | Default-off database fulfillment gate; private prior wrapper, restricted direct actions; app switch remains separate. | Direct authenticated RPC and RLS negative tests; coordinate two gates. |
| A06 identity masking | Extend known identifier checks to additional project-specific text, filename, agreement and relay surfaces; require masked packet for paid assignments. | Partial: field-aware endpoint preservation, indirect identifiers and attachment contents need further correction/proof. No second model call. Hold questionable packets; independent privacy review. |
| A07 abandoned uploads | Owner recovery for stale uncommitted uploads, conditional finalization and exact-path cleanup; committed evidence protected. | Test storage/DB failures, concurrent upload and recovery, provider deletion receipts. |
| A08 version transitions | Guard branching and rejected leaf QA; supersede prior published ancestors when approved replacement published. | Multi-file acceptance, rejected revisions, stale acceptance and preservation of prior evidence need DB/browser proof. |
| A09 invitation recovery | Reuse eligible existing auth identity after interrupted membership setup; reject incompatible identities. | Real invite/email template, redirect allowlist and revoked user tests. |
| A10 authentication mismatch | Compare application OTP setting with database requirement; fail closed; customer password unchanged; founder MFA retained. | Verify email-code delivery, expiry, revocation and recovery; no real email sent. |
| A11 stale evidence | Separate new custom-checkout gate from paid work; durable access and fresh monetary checks; actionable error hints. | Actual reconciliation and stale evidence recovery. |
| A12 scale | Financial evidence fetch paginates up to 10,000 rows; cap returns unknown instead of silently truncating. | Offset pagination not atomic; founder listing/eager panel load and larger volume need follow-up if observed. |
| A13 financial meaning | Label partial cash contribution, not profit; preserve P3 metrics. | Partial: canonical per-engagement aggregation across processor fees, AI, labor and all other costs not implemented. |
| A14 payout ambiguity | Clarify confirm/record procedure and reconcile before retry. | Partial: external payment pending/failed state and provider verification remain manual. |
| A15 handover | Require evidence reference in closure workflow. | References are owner attestations, not automatic proof of access transfer/deletion. |
| A16 custom boundaries | Preserve explicit manual concierge routes; clarify product copy. | Existing-customer upgrades, installments, larger custom purchases and out-of-contract changes remain manual; route before money movement. |
| A17 release evidence | Add P4 isolation, recovery, delivery and privacy/OTP attestation hashes; new rollback and targeted tests. | Full regression incomplete and SQL fixtures not executed. |
| A18 package | Keep all source paths; separate immutable historical archive from active handoff. | Generated public retained until updater contract is proven. |
| A19 operator clarity | Four founder navigation areas, existing controls retained, current guide. | Browser usability and accessibility unverified; no wholesale customer/partner redesign. |
| A20 copy and indexing | Product language corrections and robots exclusion for fulfillment. | No bulk acquisition publication; admission evidence still required. |

## Current journey map

| Actor/journey | Normal path | Exception/recovery |
|---|---|---|
| Visitor / prospect | Public product comparison, free tools, Discover, Alex; choose Blueprint, Transformation or Partnership. | Resume existing inquiry; corporate procurement via concierge. No fictitious progress. |
| Blueprint | Verified purchase → private customer intake → generation/review → delivery; optional included consultation. | Resume intake; generation/review failure follows existing repair and owner exception controls; payment failures use existing reconciliation. |
| Credited Transformation | Existing approved paid Blueprint → exact signed $8,500 upgrade → verified payment → implementation. | No duplicate credit; failed/expired attempt reconcile; hold disputed Blueprint. |
| Direct Transformation | Required intake → exact $10,000 signed purchase → private implementation. | No separate Blueprint purchase; missing requirements or stale approval block. |
| Partnership | Preliminary intake, mandatory discovery confirmation, approved negotiated proposal, signature, verified full payment, assignment. | Independent full-pay $25,000–$999,999.99 only; existing customers, installments, larger/custom changes go to concierge before checkout. |
| Customer account | Password sign-in, `/client`, own workspace, Q&A, approved files, version acceptance, handover. | Password recovery, multiple workspace isolation, payment hold, defect requests vs paid scope changes; verify browser paths. |
| Partner admin / employee | Invited identity, email code when enabled, current agreement, offered work, assigned users, masked packet, Q&A, invoice, deliverables. | Invite resumption, decline/unstarted release, manual settlement if work begun, stale upload recovery, revised work, payment hold, revocation. |
| Founder | Configured email code and existing MFA; Today, Customers & sales, Fulfillment & legal, Growth & settings. | Worklist and reconciliation; no other founder activated; direct database access switch for emergency stop. |
| Finance / operator | Review actual payment evidence, scope and cap, owner-approved external partner payout, recorded reference, quality and acceptance. | Ambiguous payment: verify provider first; never pay twice; use concierge for unsupported amendments. |

## Configuration and stop procedure

Keep all new gates disabled in production. Inspect actual setting values in isolated acceptance. The `SPRY_FULFILLMENT_ENABLED` application switch and database `spry_commercial_settings.fulfillment_access_enabled` must BOTH permit access for normal fulfillment. The new database column defaults false. The shared activation script checks migration presence; it does not itself establish database acceptance. For an emergency stop, disable the database switch first, then application switch and notices; direct RPC must not bypass the database stop. Previously minted signed links expire on their own short lifetime. Do not use production to test this.

`SPRY_PRIVATE_CODE_AUTH_ENABLED` and `p4_private_code_required` must match; mismatch blocks private-code options. Retain configured founder email and MFA, approved invite redirect settings and SMTP; customer email/password remains. Enable structured packets before paid work assignments, and relay, delivery, amendment and custom checkout capabilities only after their dependencies and individual acceptance. Delivery emails require `SPRY_P4_DELIVERY_NOTICES_ENABLED` and existing notification/SMTP settings. Reuse existing provider settings; no added service. Disabling custom checkout stops new orders, not otherwise eligible paid work. All monetary approval needs current financial reconciliation. Never substitute mock evidence for actual receipts.

## Six acceptance gates (all outstanding for this exact candidate)

1. Local source: exact candidate SHA, clean build, complete `npm test`; targeted tests are not a substitute. Current full suite stopped at `scripts/p0-quality-test.mjs:16` with child status null; child timeout is 20 seconds. Investigate on local runtime without weakening assertions.
2. Database: fresh disposable Supabase-compatible PostgreSQL, 90 ordered migrations and 39 rollback fixtures, concurrent transactions, direct RPC with gate off/on, cross-tenant read/write/financial actions, deposit/reassignment/hold/recovery and file version state. No production DB.
3. Browser: two unrelated customer identities, agency admin and employee, unrelated partner, sole founder; test all journey normal/error paths and cross-account denial, nav and responsive controls.
4. Providers: separately authorized isolated Stripe, SignWell, OTP and notification delivery, booking, upload/recovery receipts and reconciliation. No real payment or outgoing email without authority.
5. Legal/security: attorney-approved active versions, privacy adversarial tests across text, filenames, documents and metadata, access revocation and handover evidence. Hold unsafe packets. Partner never receives customer contact data. Confirm remaining scope limitations and actual vendor terms.
6. Controlled pilot: separately authorized one partner and one real verified engagement; reconcile all costs, revenue and actual margins; no live expansion before successful acceptance. Existing 79 individual evidence tasks remain plus the pre-release correction task. Four new P4 attestation hashes must bind actual proof to the release candidate.

No new development phase is proposed. Correct actual source gaps or acceptance failures before enabling affected paths. Do not call the candidate production-ready.
