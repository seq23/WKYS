# We Keep You Spry (WKYS)
The world moves fast. We keep you Spry.

Repository target: `seq23/WKYS`. Domain: `wekeepyouspry.com` (owner reports purchased). This repo is a dependency-free static public site, its Pages Functions and SQL. No credentials are included.

## Deploy
The Pages project `wkys` is Direct Upload, so a push alone deploys nothing. `.github/workflows/deploy.yml` builds `public/` and uploads it with `functions/`: a pull request gets a branch preview (`https://<branch>.wkys-ejt.pages.dev`, read back by `scripts/check-live.mjs`), and main deploys production only after the build and every test pass. A finished Search Loop run cannot deploy production. Production requires manual dispatch, the explicitly accepted release SHA, and the existing Stage A attestation. The funnel release adds a production gate: `SPRY_FUNNEL_RELEASE_APPROVED=true` must be set after staging acceptance. See [assessment funnel setup](docs/FUNNEL-SETUP.md). Rollback: re-promote an earlier deployment in Cloudflare Pages. Inquiries still go through `/api/inquiry` to the Google Apps Script ([configuration guide](docs/CLOUDFLARE-GOOGLE.md)).

## Local
Node 20+; no npm install needed. `npm run build && npm test`. Serve with `npx wrangler pages dev public` (clean URLs, `_headers` and functions as Pages serves them).

## Where things live
- `site/data.mjs`: the name, the three offers and their prices, and each hand-written page's title and description. A price changes only here.
- `assets/assessment-questions.js`: single source of truth for **Scopes** (`scopes`) and **Responsibilities / Buyer Roles** (`buyerRoles`), driving Step 1 of the paid intake, `/solutions`, and `/experiences` automatically. See [Scopes vs. Responsibilities](docs/SCOPES-AND-ROLES.md).
- `site/pages/*.mjs`: the 15 landing pages (niche, offer and question pages), rendered by `site/render.mjs`.
- Root `*.html`: hand-written pages; `<!--@head-->`, `<!--@header-->`, `<!--@offers-->`, `<!--@inquiry-->`, `<!--@footer-->` and `<!--@price:…-->` are filled at build. Home sections 02–04 are frozen (pinned by `scripts/check-pages.mjs`).
- `questions/`: pages written by the search loop (`search-loop.config.json`, `.github/workflows/search-loop.yml`).
- `assets/clarity.js`: the Microsoft Clarity loader and its project id (home and landing pages only).

## What's implemented
Responsive brand site, FAQ, offer, Cloudflare Pages inquiry endpoint and Google Apps Script writer, thank-you page, local interactive assessment, illustrative portal with expandable guides, privacy draft, SEO files, build and static tests. Original CSS/SVG illustrations, no remote asset dependency. Internal docs excluded from publish output.

## Authenticated application and assessment funnel
The existing founder/client applications remain separate from the illustrative `/portal` demo. The new source adds the assessment start/return pages, CRM, payment and entitlement migration, adaptive intake, draft/report workflow and founder acquisition dashboard. These additions are disabled until `SPRY_FUNNEL_ENABLED=true` is configured. The migration, new provider integrations and live application journeys require staging verification. See [assessment funnel setup](docs/FUNNEL-SETUP.md) for launch blockers and operator steps. The previous deployment and existing inquiry integration are preserved; no deployment was performed for this source release.

## Operating docs
- Commercial plan, backlog and security notes (blueprint, client kit, Boss OS spec, launch playbook, portal runbooks, the 26 Nov 2026 handoff) live in the Boss OS `wkys` brain (private), not in this public repo.
- `supabase/schema.sql`: optional future portal foundation; requires independent review and testing.
- `CLAUDE.md`: implementation guardrails for Claude Code.

## Automation extension
Apply the additive `supabase/funnel-automation.sql` after the funnel schema. See [automation setup and acceptance](docs/AUTOMATION-SETUP.md). Automation is independently gated and initially paused; scheduled execution and live provider configuration require operator approval.

## Current shared-project release
Follow [the current shared infrastructure runbook](docs/SHARED-INFRASTRUCTURE-RELEASE.md). The separate staging requirement in earlier docs is superseded. Live checkout is independently gated; sandbox receipts cannot grant real customer access.

## Launch completion increment

See `docs/FINAL-RELEASE-OPERATOR.md` before installing this cumulative source. It adds `supabase/launch-completion.sql` after the three earlier commercial migrations. Existing infrastructure is reused. The prior migrations are intentionally unchanged. Full hosted acceptance is still required; no live payments are enabled by this source archive.

## Revenue-first P0.2 acceptance

See [P0 acceptance](docs/P0-ACCEPTANCE.md) and [isolated payment activation](docs/P0-PAYMENT-ACTIVATION.md). Source readiness and actual external acceptance are separate; no production activation is authorized.

## Revenue-first P0.3 fulfillment

See [P0 fulfillment remediation](docs/P0-FULFILLMENT.md). Pause and drain both queues before applying the new migration.

## Revenue-first P0.4 quality acceptance

See [P0.4 five-profile quality acceptance](docs/P0-QUALITY.md). Five role-diverse synthetic fixtures, a bounded actual-generation/catalog-research runner and an independent rubric evaluator are acceptance-only. They do not establish actual customer demand or authorize release.

## P0 revenue-first milestone
See [P0 consolidated acceptance](docs/P0-CONSOLIDATED-ACCEPTANCE.md). Source candidate only: isolated acceptance is queued and production activation is not authorized. Existing provider activation requires exact consolidated evidence and separate owner authorization before `--apply`; read-only `--check` is unchanged.

## P1.1 canonical targeting
See [P1 targeting](docs/P1-TARGETING.md). Internal versioned buyer, role, scope, function, industry, trigger, intent and use-case taxonomy includes individuals, solopreneurs and multi-venture operators. Public intake, offers, concierge and Search Loop are unchanged until their approved successor batches. Scoring is a provisional evidence-aware heuristic, not measured buyer demand or permission to act.

## P1.2 scope-aware intake
See [P1 scope-aware intake](docs/P1-SCOPE-INTAKE.md). The existing authenticated intake supports eight canonical automation scopes, including personal, solo, multi-venture and combined personal/business. New submission requires scope and buyer selection. Previously completed reports remain unchanged; personal-only submissions omit the business financial model. No new pricing, provider activation or public acquisition changes are authorized.

## Scope-specific Blueprint economics (P1.3)
See [scope economics and report policy](docs/P1-SCOPE-ECONOMICS.md). Personal time remains separate from cash; priority ventures have independent scenarios.

## P1.4 private decision deliverables
See [decision-ready Blueprint packet](docs/P1-DECISION-DELIVERABLES.md). Verified structured publications now support private PDF/text decision documents and an editable PowerPoint, all derived from the same immutable report and financial snapshot. No new AI call, pricing change, public publication or production activation is authorized.

## Founder-managed AI providers (source-only extension)
See [P1.4A AI provider routing and cost controls](docs/P1-4A-AI-PROVIDERS.md). The existing founder panel supports encrypted OpenAI, Anthropic Claude, Gemini and Cloudflare Workers AI credentials; exact model/role selection; independent Blueprint QA; optional research analysis; and owned budgets. A temporary writer failure is retried on the same provider; private Blueprint data is never sent to Cloudflare. Apply the documented additive migrations in a disposable database first. All provider access and production activation remain disabled until external acceptance and separate authorization. Focused source fixture: `node scripts/p1-4a-ai-operations-test.mjs`.

## P1.5 Discover, landing conversion and read-only local preview (2026-12-01)

See `docs/P1-5-DISCOVER-CONVERSION-AND-LANDING-BLITZ.md`. The seven-tool hub includes a revised implementation package finder (Discover), and all 41 generated landing pages have top/bottom direct $1,500 Blueprint CTAs. All 19 question pages link to free tools. The one-time editorial batch adds eight buyer-profile and four distinct search-intent pages, without claimed keyword volume or search results. `npm run build && npm run preview` serves a read-only, API-disabled localhost preview on port 8788. Production data, checkout, auth and provider connections are not exercised. Full acceptance instructions and any outstanding browser infrastructure requirements are retained in PRIVATE-HANDOFF.

## P1.6 Alex Sales Intelligence (2026-12-01)
See [Alex sales intelligence implementation and acceptance](docs/P1-6-ALEX-SALES-INTELLIGENCE.md). The existing Alex widget and inline sales advisor now offer ephemeral, explainable role/scope/delivery guidance and three independent entry paths; no eligibility, payment, automatic quote or custom-priced deal can be authorized by Alex. Local tests run without AI provider access. P1.7 purchasing is the next source phase; browser/provider acceptance stays in PRIVATE-HANDOFF.

## P1.8 consultation and free-tools follow-up
See [the optional consultation and toolkit redesign handoff](docs/P1-8-CONSULTATION-TOOLS-FOLLOWUP.md).

### P2 lifecycle and revision checkpoint
See [P2 implementation specifications](docs/P2-ACQUISITION-IMPLEMENTATION.md) for the current source scope, disabled-by-default acquisition campaigns, controlled revisions, local regression commands and isolated acceptance. P2 is partial; no new public acquisition pages or production activation are authorized by this snapshot.

### Current P2 source checkpoint (2026-12-02)

Automated bounded acquisition generation and independent review, separately gated search/indexing observations, explicit sample engagement and role/scope segmentation are implemented. See the final current-checkpoint section of `docs/P2-ACQUISITION-IMPLEMENTATION.md` for operator commands and limits. `npm run acquisition:check` passes locally; the full regression run stopped at the pre-existing P0 quality subprocess timeout. No genuine new acquisition acceptance/publication, live indexing observations or production activation. Workflow candidates require controlled import under the existing release policy; external acceptance remains in the cumulative archive's PRIVATE-HANDOFF queue.

### Final P2 source integration (2026-12-02)
The current acquisition source includes persisted, hash-bound discovery and review checkpoints, a separate allowlisted checkpoint writer on `work/wkys-acquisition-checkpoint`, independently gated promotion PRs, accepted worksheet discovery via resources/sitemap/llms.txt, and deduplicated separately authorized IndexNow submission. Production and human merge gates are unchanged. See the final section of `docs/P2-ACQUISITION-IMPLEMENTATION.md`. The final focused acquisition suite passes; the full regression and live acceptance are not certified. No genuine new reviewed/published acquisition pages or actual search observations are claimed. P3/P4 remain outside this artifact.

### P3 conversion operations checkpoint

See [P3 conversion operations](docs/P3-CONVERSION-OPERATIONS.md) for the private founder daily brief, bounded consented sample-email experiment, migrations, activation gates, measurement limitations and remaining work. `npm run conversion:check` exercises the new local fixtures. Both P3 runtime flags remain disabled unless explicitly configured after external acceptance. The mandatory human Blueprint approval and existing optional Cal.com consultation remain unchanged.

## P3 measured operations continuation
See the current continuation section of [P3 conversion operations](docs/P3-CONVERSION-OPERATIONS.md) for reconciled closed-month economics, private usefulness ratings, publication-bound manual touch evidence and existing-founder work routing. Source only; `SPRY_P3_MEASUREMENT_ENABLED` is off by default, and disposable database and hosted acceptance remain required. No production activation.

P3 metric explanations and observed economics continuation: see the final section of `docs/P3-CONVERSION-OPERATIONS.md`. Apply `p3-observed-economics.sql` through the disposable acceptance workflow before enabling P3 measurement. No new provider or production activation authority.

P3 lean finalization checkpoint: see `docs/P3-CONVERSION-OPERATIONS.md` for gated read-only payout observations, closed-month CSV import, matched metered cost evidence, gross/net margin definitions, known qualified CRM contacts and automatic existing-founder routing. P3 remains partial; no production activation.

P3 lean provider digest checkpoint: see `docs/P3-CONVERSION-OPERATIONS.md` (current checkpoint) for scheduled payout/refund evidence, active-time measurement, fee evidence and expanded routing gates. All new runtime gates default off; use the existing disposable acceptance runner before activation. Source partial; no live acceptance claimed.

P3 lean source closeout: see the final section of [P3 conversion operations](docs/P3-CONVERSION-OPERATIONS.md) for gated refund-cohort and time-adjusted economics, order-attributed payout subset, invoice-backed bulk order-cost evidence and bounded escalation. `SPRY_P3_CLOSEOUT_ENABLED` and `SPRY_P3_ESCALATION_ENABLED` default off; final migration and isolated acceptance required. No direct bank or accounting integration.

## P4 checkpoint
See [lean P4 fulfillment plan and commercial checkpoint](docs/P4-LEAN-FULFILLMENT.md). Source partial; production remains unauthorized.

P4 private access and communication continuation: see the current section of [lean P4 fulfillment](docs/P4-LEAN-FULFILLMENT.md) for gated founder/partner email-code login, moderated private Q&A and reviewed Markdown work packet export. `npm run fulfillment:private:check` runs mocked checks. Customer password login and existing MFA policy are preserved. Private code and relay activation require isolated Auth/SQL/browser acceptance and trusted operator configuration; no production activation.

P4 delivery closeout checkpoint: see `docs/P4-LEAN-FULFILLMENT.md` (recipient notices, eligible-order selector and gated handover closure). Run `npm run fulfillment:delivery:check`; disposable database acceptance required.

P4 commercial amendments: see `docs/P4-LEAN-FULFILLMENT.md` and `npm run fulfillment:amendments:check`. Custom Partnership purchasing and final closure remain pending.

P4 negotiated Partnership proposal checkpoint: see `docs/P4-LEAN-FULFILLMENT.md` and `npm run fulfillment:proposals:check`. The private proposal is hash-bound and non-binding; requesting an agreement never authorizes payment or fulfillment. Historical partner economics reuse the existing daily digest. Custom signed checkout and assignment remain pending. No production activation.

P4 custom Partnership signing checkpoint: see `docs/P4-LEAN-FULFILLMENT.md` and `npm run fulfillment:partnership-signing:check`. Current accepted proposal, counsel-reviewed MSA/SOW and authorized signer bind to an immutable pending custom order. Shared SignWell reservation and PDF archive; custom payment and fulfillment remain blocked. No production activation.
