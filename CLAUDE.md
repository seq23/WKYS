# WKYS agent instructions
Read README and the Boss OS `wkys` brain before changes. Preserve brand and $10K flagship. Never add sales pipeline services, growth guarantees or private markets intelligence. Do not imply sample results are real. Maintain dependency-light public site; internal docs must never enter public build. Run npm run build and npm test after changes. Never commit secrets. Do not deploy, provision paid services, modify DNS, send outreach or alter production data without explicit authorization. For future authenticated portal implement tenant isolation, RLS tests, backups, deletion, rate limits and human review. Do not claim integration is live until tested against actual environment. Prefer small scoped tickets with functional acceptance criteria. Report exact changes, tests and remaining blockers.

Commercial plan, backlog and security notes live in the Boss OS `wkys` brain (private), not in this public repo.

## Cost and identity rules
- Model use: **nothing paid** for search, growth, CI or background automation (`config/llm_routing.json` pins `max_cost_usd: 0` and `paid_fallback: false`). Paying-customer Blueprint runtime routes are explicitly listed in `model-plan.allow.json` and never run in CI. See `docs/cost/zero-paid-llm.md`; enforced by `npm run model-plan:check` and `scripts/zero-paid-llm-test.mjs` (in `npm test`).
- Site identity, `sameAs`, and Spry Labs `parentOrganization` live in one file: `site/entity.json` (read by `site/data.mjs`, emitted into JSON-LD by `site/render.mjs`, watched weekly by `.github/workflows/entity-backlink-watch.yml`).

## Kit methods
- How a customer runs their AI after the Blueprint (builder-reviewer, expert panel, legal floor and growth copy, ads, and more later) lives in `data/kit-methods/`: one file per method plus one line in its index, shipped into the handoff kit by `server/kit-upgrades.mjs`. A new method never adds an intake question or changes a Blueprint prompt. Selling copy in any method follows legal floor first, growth copy inside it.
