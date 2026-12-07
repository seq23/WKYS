# WKYS Privacy Promise & Intake Retention

Checked and documented: **6 Dec 2026**.

## 1. What We Promise Customers
- Only our team sees paid Blueprint intake answers.
- We never sell customer information.
- Paid Blueprint intake is never used to train AI models and is never sent to free-tier model endpoints.
- Intake answers and AI working copies (drafts, AI review notes/verdicts, unpublished unreferenced Blueprint revisions, imported diagnostic snapshots) are deleted automatically **90 days after Blueprint delivery**, or sooner on request to `hello@wekeepyouspry.com`.
- The **delivered Blueprint** stays in the customer's private workspace until the customer asks us to delete it. Payment, contract and accounting records are retained as required for billing and legal obligations.

## 2. Dated Check of AI Provider Data-Use Terms (checked 6 Dec 2026)

| Provider | Used for | Tier required | Trains on API inputs? | Provider retention | Enforcement in WKYS |
|---|---|---|---|---|---|
| **Anthropic (Commercial API)** | Paid Blueprint drafting | Commercial API billing (`ANTHROPIC_API_KEY`) | **No** — Anthropic commercial terms exclude API inputs/outputs from model training by default. | Up to 30 days for operational/abuse monitoring (up to 2 years only if flagged for safety violation). | Commercial API key only; no consumer Claude plans. |
| **OpenAI (API)** | Fallback / comparison | Paid API billing (`OPENAI_API_KEY`) | **No** — OpenAI API data is not used to train models by default. | Up to 30 days for abuse monitoring. | Paid API key only; no consumer ChatGPT endpoints. |
| **Google Gemini (Paid Tier API)** | Independent Blueprint review | **Paid billing tier ONLY** (`PBS_GEMINI_API_KEY` / paid project) | **No on Paid Tier** — Paid-tier Gemini API inputs are not used to train Google models. *(Free tier DOES train and is forbidden.)* | Transient abuse/safety logs only under paid terms. | Free-tier 429 (`free_tier`) triggers an immediate hard stop (`GEMINI_FREE_TIER`) so intake never falls back to free tier. |
| **Cloudflare Workers AI** | Public "Ask Alex" presales advisor (never paid Blueprint intake) | Cloudflare Workers AI | **No** — Cloudflare does not use Workers AI inputs/outputs to train models and isolates customer requests. | Processed only as needed to serve the request. | Public advisor warns users not to enter names, private records or credentials. |

Recheck provider terms quarterly or before adding any new model provider.

## 3. Automated 90-Day Deletion Job
- **Migration:** `supabase/intake-retention.sql` (smoke test: `supabase/intake-retention-smoke.sql`).
- **Database RPC:** `public.spry_purge_intake(p_client uuid, p_dry_run boolean)` (executable by `service_role` only).
- **Schedule:** Called by `server/retention.mjs` (`retentionSweep`) from the business lane in `functions/api/funnel/[[path]].js` (triggered by `scheduler/worker.mjs`). The database enforces at most one real scheduled sweep per 20 hours; subsequent ticks return `not_due`.
- **Safety:** Workspaces with an active/queued `assessment_draft` job or an unreleased revision in flight are skipped (`waiting`) rather than interrupted.
- **Logging:** Every real sweep logs `WKYS_RETENTION <N> deleted, <M> checked, <W> waiting, <R> draft versions deleted, <K> kept`.

## 4. Operator Path: Delete One Customer's Intake on Request
Run from the WKYS repo root (vault injects `SUPABASE_WKYS_ACCESS_TOKEN` automatically):

```bash
# Dry-run the 90-day sweep (counts only, changes nothing):
node scripts/intake-retention.mjs --dry-run

# Dry-run deletion for one customer by email or workspace UUID:
node scripts/intake-retention.mjs --email customer@example.com --dry-run
node scripts/intake-retention.mjs --client <workspace-uuid> --dry-run

# Erase one customer's intake and AI working copies immediately:
node scripts/intake-retention.mjs --email customer@example.com
node scripts/intake-retention.mjs --client <workspace-uuid>
```

Each run prints a single census line (`OUTPUT N deleted, M checked, ...`) and exits non-zero on any error.
