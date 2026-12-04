# WKYS P1.5 — Public website positioning and scope navigation

**Scope:** Source-only P1.5 website positioning, homepage, three offer pages, eight-scope and eleven-buyer navigation. **Not deployed.** Uses the latest P1.4A AI-provider cumulative source ZIP as baseline. No checkout, backend, database, payment, provider, or customer-data mutation is performed.

## Core commercial sequence (authoritative)

1. **Initial offer: $1,500 SPRY AI Blueprint.** An independent professional plan, researched buy/configure/build/hybrid comparison, implementation specifications, private review and included consultation. The customer may follow the plan on their own; no implementation purchase is required. This is the first website purchase CTA and first offer card.
2. **Second offer: eligible $10,000 SPRY AI Transformation.** WKYS builds, tests, trains, documents and hands over the keys for an agreed bounded system, targeting a **30-day** delivery plan under accepted scope and dependencies. Verified eligible Blueprint credit applies within the $10,000 total, not on top; a direct pathway remains subject to its existing controls. An assessment alone cannot authorize implementation or activate checkout.
3. **Third offer: SPRY AI Partnership starting at $25,000.** Scope, economics, timetable and final customer pricing are individual and owner-approved; no automatic custom quotation, auto-generated price or implied credit.

**Value proposition vs. offer order are separate:** strongest promotional promise is *we build your AI system and hand you the keys*; the second value proposition is *use our professional Blueprint for self-service implementation*. The Blueprint is the initial paid offer regardless of which value proposition a visitor prefers.

## Implemented

- Homepage copy and purchase-action priority, three home offer cards in the correct order; existing approved frozen homepage sections 02–04 preserved.
- Pricing comparison and each offer page maintain distinct scope/price/eligibility limits; customer-safe custom Partnership terms only.
- `/solutions` uses the existing targeting taxonomy to display 8 scopes and 11 buyer families, maintaining privacy and personal/venture distinctions.
- Existing public discovery pages align with Blueprint-first purchase CTA and honest upgrade paths, preserving the seven tools and Alex.
- Search metadata, sitemap, llms.txt and footer navigation built from existing source, with link/price checks.
- Deterministic P1.5 source tests, page-contract checks, owner/inquiry/checkout preservation and optional read-only Playwright browser smoke.

## Operator validation (local, no providers)

From the exact unzipped nested source root:

    npm run build
    npm test
    node scripts/p1-5-positioning-test.mjs
    node scripts/check-pages.mjs
    node scripts/offer-select-test.mjs
    node scripts/form-values-test.mjs
    node scripts/clarity-test.mjs

For desktop/mobile browser acceptance in an authorized disposable environment with Chromium and Playwright installed:

    python scripts/p1-5-browser-smoke.py --evidence-dir /tmp/wkys-p15-browser-evidence

Expected: desktop H1 and offer/CTA order, all 8 scope cards and 11 buyer cards, private checkout form, mobile menu and no overflow. Save screenshots and console/network exceptions. The optional browser smoke must not interact with live checkout or send customer data.

## Handoff and activation boundary

`PRIVATE-HANDOFF/CURRENT-EXTERNAL-ACCEPTANCE-QUEUE.json` carries all prior 22 tasks unchanged plus one P1.5 browser-readability/navigation acceptance task. Browser and live provider/Postgres acceptance remain queued; they do not stop source completion. No production deployment, payment, provider mutation, CI, commit or push is authorized by this source artifact. Actual deployment requires separate authorization and existing production gates.

## Phase ledger

P0.1–P0.5, P1.1–P1.4A preserved; P1.5 website source complete in this ZIP. P1.6 Alex sales intelligence is next; P1.7 purchasing, P1.8 sample/diagnostics, P2–P4 and deferred B6.2 remain outside this artifact. External acceptance is parallel, not a new implementation phase.
