# WKYS agent instructions
Read README and the Boss OS `wkys` brain before changes. Preserve brand and $10K flagship. Never add sales pipeline services, growth guarantees or private markets intelligence. Do not imply sample results are real. Maintain dependency-light public site; internal docs must never enter public build. Run npm run build and npm test after changes. Never commit secrets. Do not deploy, provision paid services, modify DNS, send outreach or alter production data without explicit authorization. For future authenticated portal implement tenant isolation, RLS tests, backups, deletion, rate limits and human review. Do not claim integration is live until tested against actual environment. Prefer small scoped tickets with functional acceptance criteria. Report exact changes, tests and remaining blockers.

## Ship ready: finish it, or write it down
- A job is done when everything asked for is built and walked start to finish as the real customer, on a phone and a computer, and what breaks is fixed. A made-up example is not done.
- "Remaining blockers" and "Not built" hold only what only the owner can do, what waits on an outside party or a real date, and what she said no to. Anything an agent can build is built before "done". A job with phases stays open until every phase is done; "next version" or "later" is not a reason.
- Anything unfinished goes on the job's one list the same turn (its task sheet, quoted in the PR's `## Not built`), with why, who has it and what it waits for. Never a second list in this public repo.
- This never skips a yes: deploys, spend, sends and live data still need one, as above.

Commercial plan, backlog and security notes live in the Boss OS `wkys` brain (private), not in this public repo.

## Cost and identity rules
- Model use: **nothing paid** for search, growth, CI or background automation (`config/llm_routing.json` pins `max_cost_usd: 0` and `paid_fallback: false`). Paying-customer Blueprint runtime routes are explicitly listed in `model-plan.allow.json` and never run in CI. See `docs/cost/zero-paid-llm.md`; enforced by `npm run model-plan:check` and `scripts/zero-paid-llm-test.mjs` (in `npm test`).
- Site identity, `sameAs`, and Spry Labs `parentOrganization` live in one file: `site/entity.json` (read by `site/data.mjs`, emitted into JSON-LD by `site/render.mjs`, watched weekly by `.github/workflows/entity-backlink-watch.yml`).

## Kit methods
- How a customer runs their AI after the Blueprint (builder-reviewer, expert panel, legal floor and growth copy, ads, and more later) lives in `data/kit-methods/`: one file per method plus one line in its index, shipped into the handoff kit by `server/kit-upgrades.mjs`. A new method never adds an intake question or changes a Blueprint prompt. Selling copy in any method follows legal floor first, growth copy inside it.
