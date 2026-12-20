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

## Paid Blueprint run (Mac, on a deliberate command-line switch)

Claude Opus 5.5 writes the Blueprint and Gemini 3.1 Pro (a different company) checks it against the intake; a failed
check gets exactly one Claude revision and one more check, and anything still failing stops as `REVIEW_UNRESOLVED`
for the founder. The run uses the owner-dashboard routing the production app uses (`spry_ai_model_roles`, keys sealed
with AES-GCM), seeded on the throwaway database. gpt-4.1-mini then writes one Blueprint from the same stored intake for
comparison. Every call passes `scripts/e2e/paid-ai-gate.mjs`: at most 30 calls and $100 estimated per run across all
three vendors, each call's worst case checked before it is sent, one JSON line per call (vendor, model, tokens, USD).
Claude writing the Blueprint may use up to 96,000 output tokens (adaptive thinking at high effort plus the whole
Blueprint, streamed), and the database reserves money for all of them (`supabase/claude-writer-output-reservation.sql`, raised by
`supabase/blueprint-writer-room.sql`);
the Gemini check is capped at 16,000 and the gpt-4.1-mini comparison at 6,000. A transient provider failure (5xx, 529, 429, timeout) is retried only the way
production retries it: the job re-queues with the database backoff (2 min, then 10 min; 3 attempts at most), each
attempt a new reservation counted by the database budget and the gate.

```
cd ~/GitHub/boss-os && WKYS_ACCEPTANCE_PAID_AI_ALLOW=PAID_AI_TEST_CALLS_MAX_30_USD_1000 npm run -s vault:run -- \
  bash ~/GitHub/.wt-wkys-remediation/scripts/e2e/mac-run.sh ~/Work/tasks/wkys-remediation/blueprint-run --api-pay --fulfillment
```

Output, outside the repo: `blueprint-<run>.md` (Claude; the gpt-4.1-mini comparison is retired),
`ai-calls-<run>.jsonl`, and the run receipt. Without the switch the runner stops (`PAID_AI_SWITCH_OFF`, exit 3);
without a key it names the missing one (exit 2). The Gemini model has no free tier, so a key without billing is
refused (429 naming the free tier) and the run stops as `GEMINI_FREE_TIER`; no intake reaches an unpaid tier.

**$0 replay (CI runs this on every push).** `WKYS_ACCEPTANCE_AI_REPLAY_DIR=<absolute folder>` answers Claude and
Gemini from a saved paid run (`scripts/e2e/fixtures/ai-replay/`: run 35's Blueprint and Gemini's pass verdict) with no
model network: any other origin is refused, real keys are replaced by throwaway ones, and the receipt says
`aiMode: replay_no_network`. It drives the whole paid path after the writer (owner edit, owner QA, release, the
$8,500 upgrade, refund, TEST100) for free; it proves the pipeline, never the model's quality (that needs a paid run).

```
cd ~/GitHub/boss-os && WKYS_ACCEPTANCE_AI_REPLAY_DIR=~/GitHub/.wt-wkys-remediation/scripts/e2e/fixtures/ai-replay npm run -s vault:run -- \
  bash ~/GitHub/.wt-wkys-remediation/scripts/e2e/mac-run.sh ~/Work/tasks/wkys-remediation/replay-run --api-pay --fulfillment
```

Before owner QA the receipt records every refusal condition of `spry_reserve_assessment_provider` for
`publication_review` (`ownerQaPreconditions`: AI pause, owner rows, revision, status, running job, consent, paid
order, reviewer role, QA count, budget left), so a refused QA names its cause.

## Production AI routing (owner action, not a deploy)

Production picks models in the founder dashboard (AI provider & model routing, MFA): save the Anthropic and Gemini keys,
set `blueprint_generation` = anthropic / `claude-opus-5-5` (rates 5 in / 20 out microUSD per token) and
`independent_review` = gemini / `gemini-3.1-pro-preview` (4 / 18), then lift the AI emergency pause. Until then the
app keeps the legacy OpenAI environment route. The database meters Claude and Gemini only through these dashboard
routes, so they are not read from environment secrets.

## Did a paid TEST batch pass?

`node scripts/paid-batch-check.mjs <batch folder> [--source <build sha256>]` reads each run's result file and output
files and prints PASS, HELD (with the reason) or MISSING for each of the eleven buyer types. Exit 0 only when all eleven
passed on one build; exit 2 when the folder holds no result. It never reads a log or a task sheet, so a typed pass line
proves nothing.
