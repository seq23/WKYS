# WKYS P1.5 — Discover package finder, Blueprint CTAs, editorial landing batch and local preview

2026-12-01 · `seq23/WKYS` · **Source-only, no deployment**. This increment extends the latest cumulative P1.5 snapshot. Existing funnel, provider, founder and database systems remain authoritative.

## Scope of this artifact

1. **Discover Your Spry** is now a free, no-email-required implementation-package finder. It asks only scope, desired implementation ownership, workflow and team complexity, integration complexity, authorization, risk boundary and budget. It generates a preliminary **$10,000 Transformation candidate**, **$25,000+ custom Partnership review**, or **$1,500 Blueprint-first** recommendation. No contract, payment authorization, fixed-price qualification, margin estimate, or automatically generated custom quote results from a free quiz. Unknown authorization, risk, or cost boundaries fail closed to an advisory Blueprint; high budget by itself never triggers Partnership. Sensitive/safety-critical work may be unsuitable and needs independent assessment. Do not request passwords, credentials, regulated records or customer data in free fields.
2. **All 41 generated landing pages** have a prominently labeled **"Start the $1,500 Blueprint"** CTA at the top and bottom, linking directly to the preserved paid purchase route `/ai-opportunity-assessment`. The main navigation offers the same first paid action. The existing paid assessment/checkout implementation and backend eligibility remain unchanged. The primary *marketing value proposition* still emphasizes **we build and hand over the keys**; the initial *purchase* remains the independent Blueprint.
3. **All 19 question/search-intent pages** have an explicit link to all seven free resources, a relevant free tool and top/bottom Blueprint CTAs. These are generated centrally so future pages using this source renderer inherit the requirements. Search Loop's canonical action is aligned to the direct Blueprint route. Any externally generated pages under `questions/` remain separately governed by the accepted-output freeze and their own publication acceptance process.
4. **One-time editorial batch: 12 substantive pages** — 8 profiles (operations, finance, RevOps, customer support, AI transformation, PE portfolio operations, IT, HR) and 4 distinct intent pages (department roadmap, cost of implementation, four-way build/buy/configure/hybrid, CFO business case). Each has unique purpose, scope, evidence/permission boundary, solution comparison, pilot controls and CTA. Search phrases are reasoned intent hypotheses, **not claimed measured keyword volumes**; no search traffic, rankings, leads or revenue are asserted. No doorway-page mass generation or publication quota.
5. **All seven original free tools remain:** AI Readiness Assessment, AI ROI Calculator, Build Your AI Team, AI Ecosystem Builder, AI Time Savings Audit, Industry AI Opportunity Audit and Discover Your Spry. The free-tools hub and Discover description are updated.
6. **Real localhost preview:** after building source, `npm run preview` binds to `127.0.0.1:8788`; the outer artifact also carries a prebuilt portable `LOCAL-PREVIEW` directory with macOS and Windows launchers. This is a **read-only static preview**: clean URLs work, private APIs return 503 and unsafe writes are blocked. It cannot validate real auth, Supabase, payment, transactional email or provider calls.

## Local source validation

From extracted nested `WKYS-Repository.zip` root:

    npm run build
    npm test
    node scripts/check-pages.mjs
    node scripts/p1-5-positioning-test.mjs
    node scripts/p1-5-discovery-conversion-test.mjs
    npm run preview

Open `http://127.0.0.1:8788/`, `/discover`, `/free-ai-tools`, `/ai-for-finance-directors`, `/how-much-does-ai-implementation-cost`, and `/ai-opportunity-assessment` in a browser. Browser acceptance (disposable environment, no live checkout):

    python scripts/p1-5-discover-browser-smoke.py --base-url http://127.0.0.1:8788 --evidence-dir ./p1-5-browser-evidence

The browser script requires Playwright and Chromium in an authorized environment. Save the evidence JSON and desktop/mobile screenshots. Confirm no horizontal overflow, semantic labels, keyboard input, visible results, no browser errors and **no real payment/provider requests**. The local test environment in this release blocked Chromium navigation via `ERR_BLOCKED_BY_ADMINISTRATOR`; this is an external acceptance limitation and does not invalidate passing source-level tests.

## Commercial and publishing boundaries

- First purchase: verified $1,500 standalone Blueprint. Eligible credit toward $10,000 Transformation only under the existing actual payment/order and signed contract rules.
- Second: bounded $10,000 done-for-you Transformation, **target 30 days for separately accepted eligible scopes**; no automatic eligibility or guarantee.
- Third: Partnership starting at $25,000, custom statement of work and owner-approved **customer quote**, never a tool-generated automatic final price.
- Free recommendations are **not** finance screening and never expose provider rates, operating cost reserves or contribution margin.
- Static preview performs no background provider calls, sends no transactional or marketing emails and does not enable checkout.
- Do not treat real search visibility or external indexing as locally proven. Search Console and actual buyer data are separate acceptance/measurement activities.

## Handoff and next development phase

`PRIVATE-HANDOFF/CURRENT-EXTERNAL-ACCEPTANCE-QUEUE.json` retains the original tasks and adds P1.5 Discover/browser acceptance with evidence requirements. No live payment, booking, sending, production database mutation or provider credential installation is authorized. P1.5 source implementation is complete within this approved scope; **P1.6 Alex sales intelligence** remains the next separately governed development phase, not P1.5 provider acceptance.
