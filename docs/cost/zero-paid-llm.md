# Zero paid LLM — We Keep You Spry (WKYS)

Owner policy: **nothing paid** for search, growth, CI, or background automation (`config/llm_routing.json` pins `max_cost_usd: 0` and `paid_fallback: false`).

Paid AI model calls in this repository are limited strictly to the paying-customer SPRY AI Blueprint product runtime explicitly allowlisted in `model-plan.allow.json` (Group B, owner ruling 4 Dec 2026). Every other lane stays `$0`.

| Call site | What it does | Models / lane | Guard |
|---|---|---|---|
| Search Loop (`.github/workflows/search-loop.yml`, engine `seq23/search-loop`) | Weekly search discovery and drafting | Shared Boss OS `$0` model plan via `search-loop/free-reader` (`max_cost_usd: 0`, `paid_fallback: false`) | Fails closed on any reported cost or off-plan model |
| Prospect concierge (`functions/api/concierge.js`) | Optional public Q&A widget (off in production) | Free-tier Cloudflare Workers AI binding (`model-plan.allow.json` Group B) | Off until the owner says yes. Then capped at 300 calls a day (never above 400) and 15 per visitor, counted in D1 before the model runs; at the cap Alex shows built-in guidance; no paid API key. Steps: `docs/ALEX-TURN-ON.md` |
| Paying-customer Blueprint runtime (`server/ai-providers.mjs`, `server/intake-coach.mjs`, `server/trade-research.mjs`, `server/live-tool-research.mjs`) | Generates and checks paid $1,500 Blueprints for paying customers | Owner-selected WKYS keys explicitly allowlisted in `model-plan.allow.json` (Group B, owner ruling 4 Dec 2026) | Never run in CI; client text gated by `server/client-text-lanes.mjs`; acceptance tests gated by `scripts/e2e/paid-ai-gate.mjs` |
| CI and local acceptance replay (`scripts/e2e/ai-replay.mjs`, `.github/workflows/ci.yml`) | Full Blueprint & funnel E2E verification | Saved fixture replay (`$0`, no network, no API keys) | `npm run model-plan:check` + `scripts/paid-ai-gate-test.mjs` |

## Where the policy lives and how it is enforced

- Policy config: `config/llm_routing.json` (`max_cost_usd: 0`, `paid_fallback: false`; holds no model list of its own).
- Allowlist for explicit customer-product and test exceptions: `model-plan.allow.json`.
- CI enforcement: `npm run model-plan:check` runs on every PR and push to `main` (`.github/workflows/ci.yml`) and fails on any unapproved model ID or provider call.
- Repo test: `scripts/zero-paid-llm-test.mjs` runs inside `npm test` and verifies `CLAUDE.md`, this document, `config/llm_routing.json`, and the `model-plan:check` script stay wired together.
