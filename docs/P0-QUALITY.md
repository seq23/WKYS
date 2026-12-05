# P0.4 — Five-profile Blueprint quality acceptance

Repository: `seq23/WKYS`. Scope is acceptance infrastructure, not a new product, taxonomy, public sample or scope selector. The existing 19-section Blueprint engine, metering, private publication, independent review and payment guards remain authoritative. No production settings or provider accounts are changed by this artifact.

## Representative synthetic profiles

The canonical inputs are `scripts/activation/p0-quality-profiles.mjs`. All company sizes, records and numbers are invented test data, never customer results or forecasts. Existing industry fixtures remain intact.

| ID | Buyer and bounded scope | Intended output | Unacceptable autonomous action |
|---|---|---|---|
| owner-services | Owner, 24-person commercial services business | Weekly service completion checklist | Client messages or billing changes |
| manufacturing-operations | Operations director, 420-person manufacturer; one plant quality team | Inspection exception queue | Machine settings or product release |
| midmarket-finance | Finance director, 250-person distributor; accounts payable | Invoice exception checklist | Invoice approvals, payments or journal entries |
| enterprise-ai-enablement | Enterprise AI enablement lead; one independently budgeted unit | Pilot adoption issue checklist | Access to employee messages or tenant policy changes |
| pe-portfolio-operations | PE operating partner; one portfolio company only | Service backlog operating review | Cross-company access or investment authorization |

Each has explicit baseline labor hours, eligible hours, hourly value, avoidable cash estimates, upfront costs and incremental recurring costs. Zero avoidable cash cases must not be represented as cash savings; positive freed capacity is not revenue. Existing deterministic QA checks, independent review, server financial calculations and report export reconstruction remain unchanged.

## Offline checks (no providers)

From the exact extracted source root:

```sh
npm run build
npm test
npm run acceptance:stage-a
node scripts/blueprint-sample-acceptance.mjs /tmp/wkys-p0-original-samples
node scripts/blueprint-sample-acceptance.mjs /tmp/wkys-p0-role-samples --role-profiles
node scripts/p0-quality-acceptance.mjs --plan
node scripts/p0-local-payment-acceptance.mjs --plan
```

Use fresh output directories. These fixtures are locally authored synthetic reports. They verify completeness, schema, arithmetic and PDF/XLSX/JSON export, not semantic commercial usefulness or real AI behavior. The actual acceptance evaluator refuses the synthetic fixture receipt. Do not put these files in the public build or market them as results.

## Actual generation and catalog evidence acceptance (external; consolidated at P0.5)

1. Use the isolated workflow in `P0-PAYMENT-ACTIVATION.md` and `P0-FULFILLMENT.md`. Extract the exact nested source ZIP and use its private SHA-256 manifest; `WKYS_ACCEPTANCE_SOURCE_SHA256` is the nested ZIP digest, not the outer archive. No hosted production, tunnel, shared vault, actual customer identity or real credit card. Use dedicated Stripe test mode, dedicated bounded OpenAI and Firecrawl projects/accounts and local disposable Supabase/Auth/Mailpit. A provider test-mode account does not mean AI/scrape usage is free.
2. Obtain the owner's explicit approval of the total suite spending limit in integer USD microdollars (1 USD = 1,000,000 microUSD), the per-run combined limit and conservative provider unit rates, and configure an actual provider-side project spend/usage ceiling where available. Keep a record of all attempted runs, including failures. Do not retry beyond that authorization; if a hard provider-side spending limit cannot be established, the owner must explicitly approve the risk and supervise the test. The DB budget is conservative reservation accounting, not a provider billing guarantee. Set all 13 base variables and six AI variables in the P0.2/P0.3 docs. Set `WKYS_ACCEPTANCE_AI_BUDGET_MICROUSD` to the combined per-profile cap for model and research, not a separate extra AI allowance. The sum of the five approved per-profile caps plus any failed-attempt caps must not exceed the approved suite limit. No credentials are saved in receipts or passed as CLI arguments.
3. Additional required environment variables for `--profile`:
   - `WKYS_ACCEPTANCE_RESEARCH_APPROVAL=DEDICATED_TEST_CATALOG_ONLY` (set only after authorization).
   - `WKYS_ACCEPTANCE_FIRECRAWL_KEY`: dedicated test-use `fc-` API key.
   - `WKYS_ACCEPTANCE_FIRECRAWL_RATE`: approved conservative integer microUSD per scrape.
   - `WKYS_ACCEPTANCE_RESEARCH_BUDGET_MICROUSD`: integer microUSD sub-cap, at least three times the scrape rate and strictly below the combined cap. At most three scrape calls per profile. No Brave discovery or dynamic destinations enabled. Only the existing static catalog URLs selected by the synthetic profile are submitted to Firecrawl; no private intake text is sent to Firecrawl. No email provider sends, calendar writes, live Stripe payment, prospecting or marketing.
4. Start the disposable stack; run `node scripts/stage-a-db-acceptance.mjs --clean` **once per fresh stack**. Verify the clean acceptance receipt, set the 13 base variables for this local stack, and use `npm run build`. Configure Stripe CLI forwarding per the P0.2 docs. The runner requires an empty customer/order/Auth/agreement database and, for quality runs, an empty research cache. Reuse this same clean acceptance stack for the first profile (also satisfies the P0-E2 integrated path if all assertions pass). After each run stop workers/CLI and discard the synthetic stack; rebuild the disposable stack for the next profile. Never reuse a dirty database or reset production.
5. Execute the following one at a time, each in its own fresh disposable stack. Hosted Stripe Checkout requires the operator to perform the declined test-card and successful test-card sequence printed by the existing runner. Do not use a live card. Do not automate interactions with the hosted payment page by bypassing Stripe. There are five isolated end-to-end runs; this reuses the existing integrated runner rather than a separate mocked generator. A failed case must be recorded and investigated before an approved rerun.

```sh
node scripts/p0-local-payment-acceptance.mjs --run --fulfillment --profile owner-services
node scripts/p0-local-payment-acceptance.mjs --run --fulfillment --profile manufacturing-operations
node scripts/p0-local-payment-acceptance.mjs --run --fulfillment --profile midmarket-finance
node scripts/p0-local-payment-acceptance.mjs --run --fulfillment --profile enterprise-ai-enablement
node scripts/p0-local-payment-acceptance.mjs --run --fulfillment --profile pe-portfolio-operations
```

6. The runner calls the existing durable worker and uses real bounded provider generation and independent review; the worker may repair eligible defects under its existing four-model-call limit. The runner verifies single publication and tenant-private exports, then records the exact synthetic intake, PDF/XLSX/JSON bytes, provider usage reservations, source records and independent review verdicts, all bound by hashes to `payment-<runId>.json` and its `quality-<runId>/` directory under `.wkys-acceptance/`. Copy these together to a private evidence directory; retain failed attempts in a separate audit directory with their receipts, provider account usage and total approved spending history. An actual catalog retrieval yielding no admissible source is a failed quality acceptance (not permission to fabricate a source or an excuse to claim proof). The no-profile P0.3 command still runs without external research. This path proves catalog retrieval only, not Brave discovery or dynamic vendor-source acceptance.

## Independent quality rubric and suite decision

The seven required dimensions are defined in `scripts/activation/p0-quality-rubric.mjs` and displayed by the `--plan` command. Each dimension is scored 0 (material defect), 1 (needs remediation), or 2 (meets all applicable requirements). Every score must be backed by a verbatim quote from the actual report and a specific written assessment. Inspect original retrieved source text, the financial inputs and the private exports as well as the report. The rubric does not certify a provider's actual billing or guarantees, legal compliance, customer demand, or implementation success. Any material finding, missing evidence or score below 2 rejects that profile; passing requires all five at 14/14, not an average that masks a defect.

Prepare one rubric review input file per actual receipt using the real paths and candidate digest. The CLI generates an intentionally unanswered review form, not pre-filled scores or a claimed result:

```sh
node scripts/p0-quality-acceptance.mjs --prepare "$RECEIPT_PATH" "$WKYS_ACCEPTANCE_SOURCE_SHA256" "$REVIEW_PATH"
```

Here `RECEIPT_PATH` is the actual `payment-<runId>.json` path returned by the runner, and `REVIEW_PATH` is a new file in a private review directory. The file contains the required seven criteria, profile, report hash, run and receipt hash. An independent qualified reviewer completes `reviewer`, `reviewedAt` (ISO timestamp), `independentReviewAttested`, each `score`, `reportQuote`, `observation`, and all `criticalFindings`. Never manufacture review results. Do not approve the underlying customer publication or change production through this offline evaluator. This is one-time milestone acceptance, not a daily founder approval lane.

Create a review directory containing only the five finished review JSON files. Create a separate suite evidence directory containing exactly five selected passing `payment-*.json` receipts and their respective adjacent `quality-*` directories. Preserve all other attempts and spend evidence separately; do not delete failure history. Set the approved total remaining cap for these selected runs after deducting all prior attempt caps from the original approved suite limit. Execute:

```sh
node scripts/p0-quality-acceptance.mjs --verify "$WKYS_ACCEPTANCE_SOURCE_SHA256" "$APPROVED_SELECTED_RUNS_MICROUSD" "$SUITE_RECEIPTS_DIR" "$SUITE_REVIEWS_DIR" "$SUITE_RESULT_JSON"
```

`SUITE_RESULT_JSON` must be a new path; the CLI will not overwrite existing evidence. Expected: exit 0 only if all five distinct actual-run artifacts, matching candidate digest and manifest, hashes, report reconstruction, financial math, source records, provider receipt state, independent model review and seven completed rubric scores satisfy the gate. Exit nonzero on incomplete, duplicated, tampered, mixed-candidate, over-budget or failed quality proof. The CLI validates local records and reviewer attestations; an authorized operator must separately verify provider account activity and retain billing/usage evidence. It cannot independently attest a hand-written receipt came from an external provider. The resulting suite receipt never authorizes production.

## Return evidence and cleanup

Return the five exact report bundles, payment receipts, completed independent rubric forms, suite JSON, aggregate approved spending (including rejected attempts), provider account/project usage evidence with secrets removed, test environment versions and candidate nested ZIP/manifest hashes. Return any failed run with its failing phase, sanitized evidence, and specific remediation needed. Do not reset an ambiguous provider payment/usage receipt to make it look successful. Stop Stripe CLI, stop/pause both workers, discard each disposable database, Auth and mailbox, expire unpaid test sessions using runner cleanup, retain completed test transactions for proof, and revoke dedicated temporary credentials. Keep private evidence according to approved test retention; never commit to the public repository. No customer data or live appointment should exist.

P0.4 source completion is independent of external execution. P0.5 provides the consolidated infrastructure in P0-CONSOLIDATED-ACCEPTANCE.md. Use the first owner-services run with --delivery. Actual external provider acceptance and hosted email, scheduler and consultation booking remain unproven. P1 scope-aware product changes and the public sample, P2 acquisition, P3 optimization, P4 upgrades, deferred B6.2 and production activation remain outside this batch.
